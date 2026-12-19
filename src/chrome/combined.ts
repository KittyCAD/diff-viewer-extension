import { decodeMesh, encodeMesh } from './mesh'
import { MessageIds } from './types'

// A port belongs to one comparison. Leaving Combined cancels only its worker.
chrome.runtime.onConnect.addListener(port => {
    if (port.name !== MessageIds.PrepareCombined) return
    const worker = new Worker(
        new URL('../components/viewer/combined.worker.ts', import.meta.url),
        { type: 'module' }
    )
    port.onDisconnect.addListener(() => worker.terminate())
    worker.onerror = () => {
        worker.terminate()
        port.disconnect()
    }
    worker.onmessage = ({ data }: MessageEvent<Float32Array[]>) => {
        port.postMessage(data.map(encodeMesh))
    }
    port.onMessage.addListener((meshes: string[]) => {
        const positions = meshes.map(decodeMesh)
        worker.postMessage(
            positions,
            positions.map(mesh => mesh.buffer)
        )
    })
})
