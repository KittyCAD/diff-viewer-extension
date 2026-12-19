import {
    Box3,
    BufferGeometry,
    Group,
    BufferAttribute,
    LoadingManager,
    Matrix3,
    Mesh,
    MeshBasicMaterial,
    Sphere,
    Vector3,
} from 'three'
import { useEffect, useState } from 'react'
import { GLTFLoader, OBJLoader } from 'three-stdlib'
import { Buffer } from 'buffer'

// Only parse the downloaded model. A repository must not trigger extra requests.
const manager = new LoadingManager().setURLModifier(url => {
    if (!url.startsWith('data:')) throw Error('External glTF resource')
    return url
})

async function loadGltf(data: ArrayBuffer | string) {
    const loader = new GLTFLoader(manager)
    // The viewer supplies its own materials. Skip embedded textures, too.
    loader.register(() => ({
        name: 'preview',
        loadMaterial: async () => new MeshBasicMaterial(),
    }))
    const { scene } = await loader.parseAsync(data, '')
    scene.updateMatrixWorld()
    const meshes: Mesh[] = []
    let count = 0
    scene.traverse(node => {
        if (!(node instanceof Mesh)) return
        meshes.push(node)
        count +=
            node.geometry.index?.count ??
            node.geometry.attributes.position.count
    })
    if (!count) throw Error('Empty glTF scene')

    // Combined consumes unindexed triangles in Z-up millimetres. glTF is Y-up in metres.
    const positions = new Float32Array(3 * count)
    const normals = new Float32Array(3 * count)
    const v = new Vector3()
    let cursor = 0
    for (const { geometry, matrixWorld } of meshes) {
        const { index, attributes } = geometry
        if (!attributes.normal) geometry.computeVertexNormals()
        const normalMatrix = new Matrix3().getNormalMatrix(matrixWorld)
        const order = matrixWorld.determinant() < 0 ? [0, 2, 1] : [0, 1, 2]
        const size = index?.count ?? attributes.position.count
        for (let i = 0; i < size; i += 3) {
            for (const offset of order) {
                const vertex = index ? index.getX(i + offset) : i + offset
                v.fromBufferAttribute(attributes.position, vertex).applyMatrix4(
                    matrixWorld
                )
                v.set(v.x, -v.z, v.y)
                    .multiplyScalar(1000)
                    .toArray(positions, cursor)
                v.fromBufferAttribute(
                    attributes.normal,
                    vertex
                ).applyNormalMatrix(normalMatrix)
                v.set(v.x, -v.z, v.y).toArray(normals, cursor)
                cursor += 3
            }
        }
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(positions, 3))
    geometry.setAttribute('normal', new BufferAttribute(normals, 3))
    return geometry
}

export async function loadGeometry(file: string) {
    const bytes = Buffer.from(file, 'base64')
    let geometry: BufferGeometry
    if (bytes.toString('utf8', 0, 4) === 'glTF') {
        const data =
            bytes.byteLength === bytes.buffer.byteLength
                ? bytes.buffer
                : Uint8Array.from(bytes).buffer
        geometry = await loadGltf(data)
    } else {
        const text = bytes.toString()
        geometry = text.trimStart().startsWith('{')
            ? await loadGltf(text)
            : (new OBJLoader().parse(text).children[0] as Mesh)?.geometry
    }
    if (!geometry) throw Error('No mesh in preview')
    geometry.computeBoundingSphere()
    return geometry
}

export function useGeometry(file?: string) {
    const [geometry, setGeometry] = useState<BufferGeometry | null>()
    useEffect(() => {
        if (!file) return
        let active = true
        setGeometry(undefined)
        loadGeometry(file).then(
            result => {
                if (active) setGeometry(result)
            },
            () => {
                if (active) setGeometry(null)
            }
        )
        return () => {
            active = false
        }
    }, [file])
    return file ? geometry : undefined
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
