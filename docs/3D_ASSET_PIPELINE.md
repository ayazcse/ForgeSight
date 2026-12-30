# Automotive 3D Asset Pipeline

ForgeSight now includes an optimized, embedded-buffer glTF vehicle asset at `frontend/public/assets/automotive/vehicle-body.gltf`. The digital twin loads this model for the moving vehicle instances and retains the procedural Three.js vehicle as a loading fallback. The included asset is generated demonstration geometry—not customer CAD or licensed OEM engineering geometry. Production-cell models remain procedural Three.js geometry.

## Asset targets

| Asset key | Preferred source | Target use |
|---|---|---|
| `vehicle-body.glb` | Approved body-in-white / exterior CAD | Vehicle traceability object |
| `robot-weld-cell.glb` | Robot supplier CAD or customer layout | Body shop cell |
| `paint-booth.glb` | Customer facility CAD | Paint / inspection cell |
| `powertrain-marriage.glb` | Approved engine / e-drive assembly CAD | Powertrain station |
| `end-of-line.glb` | Test-equipment supplier CAD | Final quality gate |
| `factory-shell.glb` | Customer IFC / Revit / plant CAD | Facility structure |

## Export contract

1. Obtain written permission to use each OEM, supplier or customer model. Remove confidential drawings, serials and proprietary annotations not approved for the pilot.
2. Convert source CAD/BIM in the customer's approved toolchain. Export GLB/glTF 2.0 with PBR materials and embedded textures.
3. Use metres, Y-up, consistent forward direction (+X for the vehicle travel direction in the current scene).
4. Apply transforms, triangulate, recalculate normals, remove hidden internal geometry, and create sensible pivots at the asset's floor/contact plane.
5. Keep individual machine assemblies separate from the factory shell so visibility, selection and telemetry mapping can be managed independently.
6. Optimise mesh complexity and texture sizes for the target browser/GPU. Use Draco or Meshopt only when the web loader is configured for the matching decoder.
7. Validate materials, wheel/floor contact, bounding boxes, origin, scale, animation clips and mobile performance before merging.

## Current scene coordinate conventions

- Plant floor is approximately Y = -0.34.
- Vehicle travel is along +X.
- The vehicle's longitudinal axis is +X; width is along Z.
- Body shop, paint, powertrain and final inspection stations are arranged in that order along +X.
- The reject / quality-hold spur is on the positive-Z side; the finished-vehicle lane is near the main conveyor.

## Integration checklist

- [x] A generated demonstration glTF vehicle asset is committed and loaded by the 3D scene.
- [ ] Customer-approved source files and licence recorded.
- [ ] GLB reviewed for hidden geometry and metadata leakage.
- [ ] Scale/orientation and contact points checked in the live scene.
- [ ] Material/texture performance checked on a mid-range laptop.
- [ ] Each imported asset has a stable asset ID and station mapping.
- [ ] Fallback procedural model retained for missing assets.
- [ ] Browser console and network requests verified after deployment.

## Important

The current procedural car and station geometry are demonstration assets, not exact OEM engineering geometry. Do not use them for engineering design, collision clearance, robot reach studies, safety analysis or manufacturing tolerances.
