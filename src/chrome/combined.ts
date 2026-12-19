// GitHub's worker-src policy doesn't allow a worker in the content script.
// Keep the computation and its lifetime inside this extension frame.
window.onmessage = event => {
    const [port] = event.ports
    if (
        event.origin !== 'https://github.com' ||
        event.source !== parent ||
        !port
    )
        return
    window.onmessage = null
    const worker = new Worker(
        new URL('../components/viewer/combined.worker.ts', import.meta.url),
        { type: 'module' }
    )
    worker.onerror = () => port.postMessage(null)
    worker.onmessage = ({ data }: MessageEvent<Float32Array[]>) => {
        port.postMessage(
            data,
            data.map(part => part.buffer)
        )
    }
    worker.postMessage(event.data)
}
parent.postMessage('zoo-combined-ready', 'https://github.com')
