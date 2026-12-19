import { expect, it, vi } from 'vitest'
import { MessageIds } from './types'
import { getFileBlob } from './diff'

vi.mock('./diff', () => ({ getFileBlob: vi.fn() }))

it('handles the first preview on worker startup without a warm-up delay', async () => {
    const addListener = vi.fn()
    const get = vi.fn()
    vi.stubGlobal('chrome', {
        runtime: { onMessage: { addListener } },
        storage: { local: { get } },
    })
    try {
        await import('./background')
        const listener = addListener.mock.calls[0][0]
        const respond = vi.fn()
        const data = {
            owner: 'KittyCAD',
            repo: 'diff-samples',
            sha: 'main',
            filename: 'models/box.stl',
        }
        vi.mocked(getFileBlob).mockResolvedValue({ blob: 'model' })
        expect(
            listener({ id: MessageIds.GetFileBlob, data }, {}, respond)
        ).toBe(true)
        expect(respond).not.toHaveBeenCalled()
        get.mock.calls[0][1]({ gtk: 'github' })
        await Promise.resolve()
        expect(respond).not.toHaveBeenCalled()
        get.mock.calls[1][1]({ ktk: 'zoo' })
        await vi.waitFor(() =>
            expect(respond).toHaveBeenCalledWith({ blob: 'model' })
        )
    } finally {
        vi.unstubAllGlobals()
    }
})
