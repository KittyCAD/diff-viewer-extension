import {
    Box3,
    BufferAttribute,
    BufferGeometry,
    Group,
    LoadingManager,
    Mesh,
    MeshBasicMaterial,
    Sphere,
    Vector3,
} from 'three'
import { GLTFLoader, OBJLoader } from 'three-stdlib'
import { Buffer } from 'buffer'

export function loadGeometry(file: string): BufferGeometry | undefined {
    const loader = new OBJLoader()
    const buffer = Buffer.from(file, 'base64').toString()
    const group = loader.parse(buffer)
    console.log(`Model ${group.id} loaded`)
    const geometry = (group.children[0] as Mesh)?.geometry
    if (geometry) {
        geometry.computeBoundingSphere() // will be used for auto-centering
    }
    return geometry
}

export function getCommonSphere(
    beforeGeometry: BufferGeometry,
    afterGeometry: BufferGeometry
) {
    const group = new Group()
    const dummyMaterial = new MeshBasicMaterial()
    group.add(new Mesh(beforeGeometry, dummyMaterial))
    group.add(new Mesh(afterGeometry, dummyMaterial))
    const boundingBox = new Box3().setFromObject(group)
    const center = new Vector3()
    boundingBox.getCenter(center)
    return boundingBox.getBoundingSphere(new Sphere(center))
}

// A comparison is self-contained. Never follow resource URLs from the model.
const manager = new LoadingManager().setURLModifier(() => {
    throw Error('External comparison resource')
})

export async function loadComparison(file: string) {
    const bytes = Buffer.from(file, 'base64')
    const data =
        bytes.byteLength === bytes.buffer.byteLength
            ? bytes.buffer
            : Uint8Array.from(bytes).buffer
    const { scene } = await new GLTFLoader(manager).parseAsync(data, '')
    // glTF uses Y-up metres. The viewer uses Z-up millimetres.
    scene.rotation.x = Math.PI / 2
    scene.scale.setScalar(1000)
    scene.updateMatrixWorld()

    function layer(name: string) {
        const root = scene.children.find(child => child.name === name)
        if (!root) throw Error(`Missing comparison group: ${name}`)
        const meshes: Mesh[] = []
        let count = 0
        root.traverse(node => {
            if (!(node instanceof Mesh)) return
            meshes.push(node)
            count +=
                node.geometry.index?.count ??
                node.geometry.attributes.position.count
        })
        const positions = new Float32Array(count * 3)
        const v = new Vector3()
        let cursor = 0
        for (const { geometry, matrixWorld } of meshes) {
            const { index, attributes } = geometry
            const order = matrixWorld.determinant() < 0 ? [0, 2, 1] : [0, 1, 2]
            const size = index?.count ?? attributes.position.count
            for (let i = 0; i < size; i += 3) {
                for (const offset of order) {
                    const vertex = index ? index.getX(i + offset) : i + offset
                    v.fromBufferAttribute(attributes.position, vertex)
                        .applyMatrix4(matrixWorld)
                        .toArray(positions, cursor)
                    cursor += 3
                }
            }
        }
        return positions
    }

    const unchanged = layer('Unchanged')
    const old = layer('Old')
    const added = layer('New')
    function revision(changes: Float32Array) {
        const positions = new Float32Array(unchanged.length + changes.length)
        if (!positions.length) throw Error('Empty STEP revision')
        positions.set(unchanged)
        positions.set(changes, unchanged.length)
        const geometry = new BufferGeometry()
        geometry.setAttribute('position', new BufferAttribute(positions, 3))
        geometry.computeVertexNormals()
        return geometry
    }
    return {
        beforeGeometry: revision(old),
        afterGeometry: revision(added),
        // Match the local worker's order: unchanged, additions, deletions.
        parts: [unchanged, added, old],
    }
}
