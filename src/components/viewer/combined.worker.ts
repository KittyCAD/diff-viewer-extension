import { geom3 } from '@jscad/modeling/src/geometries'
import { intersect, subtract } from '@jscad/modeling/src/operations/booleans'
import type { Vec3 } from '@jscad/modeling/src/maths/types'

// OBJLoader returns unindexed triangles. Keep the original buffers for 2-up.
function solid(positions: Float32Array) {
    const vertex = (i: number): Vec3 => [
        positions[i],
        positions[i + 1],
        positions[i + 2],
    ]
    const points: Vec3[][] = []
    for (let i = 0; i < positions.length; i += 9) {
        points.push([vertex(i), vertex(i + 3), vertex(i + 6)])
    }
    return geom3.fromPoints(points)
}

function triangles(part: geom3.Geom3) {
    // The boolean operations return convex polygons. Fan each into triangles.
    const result: number[] = []
    for (const face of geom3.toPoints(part)) {
        for (let i = 2; i < face.length; i++) {
            result.push(...face[0], ...face[i - 1], ...face[i])
        }
    }
    return new Float32Array(result)
}

self.onmessage = ({ data }: MessageEvent<Float32Array[]>) => {
    const [before, after] = data.map(solid)
    const parts = [
        intersect(before, after),
        subtract(after, before),
        subtract(before, after),
    ].map(triangles)
    self.postMessage(parts, { transfer: parts.map(part => part.buffer) })
}
