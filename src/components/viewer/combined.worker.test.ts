import { BoxGeometry, Vector3 } from 'three'
import { expect, it, vi } from 'vitest'

function volume(vertices: Float32Array) {
    const at = (i: number) => new Vector3().fromArray(vertices, i)
    let sum = 0
    for (let i = 0; i < vertices.length; i += 9) {
        sum += at(i).dot(at(i + 3).cross(at(i + 6))) / 6
    }
    return sum
}

it('splits coplanar faces into unchanged, added and removed volumes', async () => {
    const worker = { postMessage: vi.fn(), onmessage: vi.fn() }
    vi.stubGlobal('self', worker)
    try {
        await import('./combined.worker')
        // Overlapping boxes span [0, 3] and [1, 6] on X.
        const box = (width: number, center: number) =>
            new BoxGeometry(width, 1, 1, 50)
                .translate(center, 0, 0)
                .toNonIndexed().attributes.position.array
        worker.onmessage({ data: [box(3, 1.5), box(5, 3.5)] })
        const [common, added, removed] = worker.postMessage.mock.calls[0][0]
        expect(volume(common)).toBeCloseTo(2)
        expect(volume(added)).toBeCloseTo(3)
        expect(volume(removed)).toBeCloseTo(1)
    } finally {
        vi.unstubAllGlobals()
    }
})
