"""Train a baseline MobileNetV3 classifier on a folder-split industrial dataset.

Expected layout:
  dataset/
    train/<class_name>/*.jpg
    val/<class_name>/*.jpg
    test/<class_name>/*.jpg

This script reports measured metrics; it never invents benchmark results.
"""
from __future__ import annotations

import argparse
import json
import random
from pathlib import Path

import numpy as np
import torch
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score
from torch import nn
from torch.utils.data import DataLoader
from torchvision import datasets, models, transforms


IMAGE_SIZE = 224


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Train ForgeSight's baseline defect classifier.")
    parser.add_argument("--data", type=Path, required=True, help="Dataset root with train/val/test folders.")
    parser.add_argument("--output", type=Path, default=Path("artifacts/forgesight_mobilenet_v3.pt"))
    parser.add_argument("--epochs", type=int, default=12)
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--learning-rate", type=float, default=3e-4)
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--device", choices=("auto", "cpu", "cuda"), default="auto")
    return parser.parse_args()


def seed_everything(seed: int) -> None:
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(seed)


def build_loaders(data_root: Path, batch_size: int, workers: int):
    train_transform = transforms.Compose([
        transforms.Resize((IMAGE_SIZE, IMAGE_SIZE)),
        transforms.RandomHorizontalFlip(),
        transforms.RandomRotation(8),
        transforms.ColorJitter(brightness=0.12, contrast=0.12),
        transforms.ToTensor(),
        transforms.Normalize(mean=(0.485, 0.456, 0.406), std=(0.229, 0.224, 0.225)),
    ])
    eval_transform = transforms.Compose([
        transforms.Resize((IMAGE_SIZE, IMAGE_SIZE)),
        transforms.ToTensor(),
        transforms.Normalize(mean=(0.485, 0.456, 0.406), std=(0.229, 0.224, 0.225)),
    ])

    datasets_by_split = {
        "train": datasets.ImageFolder(data_root / "train", transform=train_transform),
        "val": datasets.ImageFolder(data_root / "val", transform=eval_transform),
        "test": datasets.ImageFolder(data_root / "test", transform=eval_transform),
    }
    class_names = datasets_by_split["train"].classes
    if len(class_names) < 2:
        raise ValueError("At least two defect classes are required.")
    for split, dataset in datasets_by_split.items():
        if dataset.classes != class_names:
            raise ValueError(f"Class folders in {split}/ do not match train/: {dataset.classes}")

    loaders = {
        split: DataLoader(
            dataset,
            batch_size=batch_size,
            shuffle=(split == "train"),
            num_workers=workers,
            pin_memory=torch.cuda.is_available(),
        )
        for split, dataset in datasets_by_split.items()
    }
    return loaders, class_names


def evaluate(model: nn.Module, loader: DataLoader, device: torch.device, class_names: list[str]):
    model.eval()
    actual, predicted = [], []
    with torch.no_grad():
        for images, labels in loader:
            logits = model(images.to(device))
            predicted.extend(logits.argmax(dim=1).cpu().tolist())
            actual.extend(labels.tolist())

    metrics = {
        "accuracy": float(accuracy_score(actual, predicted)),
        "macro_f1": float(f1_score(actual, predicted, average="macro", zero_division=0)),
        "classification_report": classification_report(
            actual, predicted, labels=list(range(len(class_names))),
            target_names=class_names, output_dict=True, zero_division=0,
        ),
        "confusion_matrix": confusion_matrix(
            actual, predicted, labels=list(range(len(class_names)))
        ).tolist(),
    }
    return metrics


def main() -> None:
    args = parse_args()
    if args.epochs < 1 or args.batch_size < 1:
        raise ValueError("epochs and batch-size must be positive.")
    seed_everything(args.seed)

    if args.device == "cuda" and not torch.cuda.is_available():
        raise RuntimeError("CUDA was requested but is not available.")
    device = torch.device(
        "cuda" if args.device == "cuda" or (args.device == "auto" and torch.cuda.is_available())
        else "cpu"
    )

    loaders, class_names = build_loaders(args.data, args.batch_size, args.workers)
    model = models.mobilenet_v3_small(weights=models.MobileNet_V3_Small_Weights.DEFAULT)
    model.classifier[-1] = nn.Linear(model.classifier[-1].in_features, len(class_names))
    model.to(device)

    criterion = nn.CrossEntropyLoss()
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.learning_rate, weight_decay=1e-4)
    best_f1 = -1.0
    best_state = None

    for epoch in range(1, args.epochs + 1):
        model.train()
        running_loss = 0.0
        for images, labels in loaders["train"]:
            images, labels = images.to(device), labels.to(device)
            optimizer.zero_grad(set_to_none=True)
            loss = criterion(model(images), labels)
            loss.backward()
            optimizer.step()
            running_loss += loss.item() * images.size(0)

        val_metrics = evaluate(model, loaders["val"], device, class_names)
        train_loss = running_loss / len(loaders["train"].dataset)
        print(json.dumps({
            "epoch": epoch,
            "train_loss": round(train_loss, 5),
            "val_accuracy": round(val_metrics["accuracy"], 5),
            "val_macro_f1": round(val_metrics["macro_f1"], 5),
        }))
        if val_metrics["macro_f1"] > best_f1:
            best_f1 = val_metrics["macro_f1"]
            best_state = {key: value.detach().cpu().clone() for key, value in model.state_dict().items()}

    if best_state is None:
        raise RuntimeError("Training did not produce a model checkpoint.")
    model.load_state_dict(best_state)
    test_metrics = evaluate(model, loaders["test"], device, class_names)

    args.output.parent.mkdir(parents=True, exist_ok=True)
    checkpoint = {
        "model_name": "mobilenet_v3_small",
        "state_dict": model.cpu().state_dict(),
        "class_names": class_names,
        "image_size": IMAGE_SIZE,
        "normalization": {
            "mean": [0.485, 0.456, 0.406],
            "std": [0.229, 0.224, 0.225],
        },
        "test_metrics": test_metrics,
    }
    torch.save(checkpoint, args.output)
    metrics_path = args.output.with_suffix(".metrics.json")
    metrics_path.write_text(json.dumps(test_metrics, indent=2), encoding="utf-8")
    print(json.dumps({
        "saved_model": str(args.output),
        "saved_metrics": str(metrics_path),
        "test_accuracy": round(test_metrics["accuracy"], 5),
        "test_macro_f1": round(test_metrics["macro_f1"], 5),
        "classes": class_names,
        "device": str(device),
    }, indent=2))


if __name__ == "__main__":
    main()
