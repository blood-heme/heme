# Pick Studio

3D lighting, camera and picking. Open the project in **Interact** mode. Hover over the sphere and cube. Hold either shape to zoom in, then release.

Two Primitive nodes supply geometry to separate Mesh Instances. Each instance has its own material and Pick ID. Pointer Events 3D connects to the renderer’s pointers input. The **Pick ID** property drives the blue rim light’s intensity. Empty space gives 0, the orb gives 1 and the box gives 3.

Follow the pressed and released events through **Press zoom** and **Lens**. The camera’s field of view moves from 34° to 27°. Try changing the box’s Pick ID to 1, then compare the lighting again. Switch the camera to orthographic to see why a field-of-view animation needs perspective.

The check reads the mesh handles from the exported draw commands and feeds them back through the host pick interface. It verifies the resulting lighting and camera changes. To check real hit boundaries, move the pointer across the visible silhouettes in the Metal preview.

Run from the repository root.

```sh
./heme editor "examples/18. Pick Studio"
./heme build "examples/18. Pick Studio"
node "examples/18. Pick Studio/test.mjs"
```
