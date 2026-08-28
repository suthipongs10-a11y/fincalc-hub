import * as THREE from 'three';

/**
 * A reuse pool for scene objects.
 *
 * The world scrolls forever, so platforms, enemies and pickups stream in and
 * out continuously. Creating a mesh per frame would allocate, upload geometry
 * and thrash the GC on exactly the device class that can least afford it, so
 * nothing is ever created after the first time it is needed: a frame claims
 * what it wants and whatever it did not claim is hidden.
 */
export class Pool<T extends THREE.Object3D> {
  private items: T[] = [];
  private cursor = 0;

  constructor(
    private parent: THREE.Object3D,
    private make: () => T
  ) {}

  /** Take the next object, creating one only if the pool has run dry. */
  claim(): T {
    let item = this.items[this.cursor];
    if (!item) {
      item = this.make();
      this.items.push(item);
      this.parent.add(item);
    }
    item.visible = true;
    this.cursor++;
    return item;
  }

  /** Call at the start of a frame. */
  begin(): void {
    this.cursor = 0;
  }

  /** Call at the end of a frame: hides everything the frame did not claim. */
  end(): void {
    for (let i = this.cursor; i < this.items.length; i++) this.items[i].visible = false;
  }

  dispose(): void {
    for (const item of this.items) {
      this.parent.remove(item);
      item.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
      });
    }
    this.items = [];
    this.cursor = 0;
  }
}
