import { Octokit } from '@octokit/rest'
import { Client } from '@kittycad/lib'
import { describe, expect, it, vi } from 'vitest'
import type { DiffEntry } from './types'
import { downloadFile, getFileDiff, isFilenameSupported } from './diff'

it('checks if the filename has a supported extension', () => {
    expect(isFilenameSupported('noextension')).toBe(false)
    expect(isFilenameSupported('unsupported.txt')).toBe(false)
    expect(isFilenameSupported('supported.obj')).toBe(true)
    expect(isFilenameSupported('supported.stl')).toBe(true)
    expect(isFilenameSupported('supported.stp')).toBe(true)
    expect(isFilenameSupported('supported.step')).toBe(true)
})

describe('Function downloadFile', () => {
    it('downloads a public regular github file', async () => {
        const github = new Octokit()
        // https://github.com/KittyCAD/kittycad.ts/blob/0c61ffe45d8b2c72b3d98600e9c50a8a404226b9/example.obj
        const response = await downloadFile(
            github,
            'KittyCAD',
            'kittycad.ts',
            '0c61ffe45d8b2c72b3d98600e9c50a8a404226b9',
            'example.obj'
        )
        // TODO: add hash validation or something like that
        expect(await response.text()).toHaveLength(37077)
    })

    it('downloads a public LFS github file', async () => {
        const github = new Octokit()
        // https://github.com/pierremtb/SwGitExample/be3e3897450f28b4166fa1039db06e7d0351dc9b/main/Part1.SLDPRT
        const response = await downloadFile(
            github,
            'pierremtb',
            'SwGitExample',
            'be3e3897450f28b4166fa1039db06e7d0351dc9b',
            'Part1.SLDPRT'
        )
        // TODO: add hash validation or something like that
        expect(await response.text()).toHaveLength(70702)
    })
})

it('compares both STEP revisions in one authenticated request', async () => {
    const github = new Octokit({
        request: {
            fetch: async (url: string) => {
                const ref = new URL(url).searchParams.get('ref')
                return new Response(JSON.stringify({ download_url: ref }), {
                    headers: { 'Content-Type': 'application/json' },
                })
            },
        },
    })
    const fetch = vi.fn(
        async (url: string, init?: RequestInit) =>
            new Response(init ? 'glTF' : url)
    )
    vi.stubGlobal('fetch', fetch)
    try {
        const file = { filename: 'box.stp', status: 'modified' } as DiffEntry
        const result = await getFileDiff(
            github,
            new Client('test'),
            'owner',
            'repo',
            'head',
            'base',
            file
        )
        expect(result).toEqual({
            comparison: Buffer.from('glTF').toString('base64'),
        })
        expect(fetch).toHaveBeenCalledTimes(3)
        const [url, request] = fetch.mock.calls[2]
        expect(url).toBe('https://api.kittycad.io/file/comparison')
        expect(request).toMatchObject({
            method: 'POST',
            headers: { Authorization: 'Bearer test' },
        })
        const form = request!.body as FormData
        expect(await (form.get('old') as Blob).text()).toBe('base')
        expect(await (form.get('new') as Blob).text()).toBe('head')
    } finally {
        vi.unstubAllGlobals()
    }
})
