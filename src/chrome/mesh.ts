import { Buffer } from 'buffer'

// Chrome's JSON messaging cannot preserve typed arrays. Send packed positions
// instead of serializing every coordinate as a separate property.
export function encodeMesh(positions: ArrayBufferView) {
    return Buffer.from(
        positions.buffer,
        positions.byteOffset,
        positions.byteLength
    ).toString('base64')
}

export function decodeMesh(data: string) {
    const bytes = Buffer.from(data, 'base64')
    return new Float32Array(
        bytes.buffer,
        bytes.byteOffset,
        bytes.byteLength / Float32Array.BYTES_PER_ELEMENT
    )
}
