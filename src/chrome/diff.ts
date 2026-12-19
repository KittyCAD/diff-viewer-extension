import { Octokit } from '@octokit/rest'
import { api_calls, Client, file } from '@kittycad/lib'
import { ContentFile, DiffEntry, FileBlob, FileDiff } from './types'
import { FileImportFormat_type } from '@kittycad/lib/dist/types/src/models'
import { Buffer } from 'buffer'

export const extensionToSrcFormat: {
    [extension: string]: FileImportFormat_type
} = {
    // expected one of `fbx`, `gltf`, `obj`, `ply`, `sldprt`, `step`, `stl`
    fbx: 'fbx',
    gltf: 'gltf',
    glb: 'gltf',
    obj: 'obj',
    ply: 'ply',
    sldprt: 'sldprt',
    stp: 'step',
    step: 'step',
    stl: 'stl',

    // Disabled in new format api
    // dae: 'dae',
}

export function isFilenameSupported(filename: string): boolean {
    const extension = filename.split('.').pop()
    return !!(extension && extensionToSrcFormat[extension])
}

export async function downloadFile(
    octokit: Octokit,
    owner: string,
    repo: string,
    ref: string,
    path: string
): Promise<Blob> {
    // First get some info on the blob with the Contents api
    const content = await octokit.rest.repos.getContent({
        owner,
        repo,
        path,
        ref,
        request: { cache: 'reload' }, // download_url provides a token that seems very short-lived
    })
    const contentFile = content.data as ContentFile

    if (!contentFile.download_url) {
        throw Error(`No download URL associated with ${path} at ${ref}`)
    }

    // Then actually use the download_url (that supports LFS files and has a token) to write the file
    console.log(`Downloading ${contentFile.download_url}...`)
    const response = await fetch(contentFile.download_url)
    if (!response.ok) throw response
    return await response.blob()
}

async function convert(client: Client, blob: Blob, extension: string) {
    const body = await blob.arrayBuffer()
    const src_format = extensionToSrcFormat[extension]
    if (src_format === 'obj' || src_format === 'gltf') {
        return Buffer.from(body).toString('base64')
    }
    const response = await file.create_file_conversion({
        client,
        body,
        src_format,
        output_format: 'glb',
    })
    if ('error_code' in response) throw response
    const { id } = response
    let { status, outputs } = response
    console.log(`File conversion: ${id}, ${status}`)
    let retries = 0
    while (status !== 'completed' && status !== 'failed') {
        if (retries >= 60) {
            console.log('Async conversion took too long, aborting.')
            break
        }
        retries++
        await new Promise(resolve => setTimeout(resolve, 1000))
        const response = await api_calls.get_async_operation({ client, id })
        if ('error_code' in response) throw response
        status = response.status
        console.log(`File conversion: ${id}, ${status} (retry #${retries})`)
        if ('outputs' in response) {
            outputs = response.outputs
        }
    }
    if (status !== 'completed' || !outputs?.['source.glb'])
        throw Error('Missing GLB preview')
    return outputs['source.glb']
}

export async function getFileDiff(
    github: Octokit,
    kittycad: Client,
    owner: string,
    repo: string,

    sha: string,
    parentSha: string,
    file: DiffEntry
): Promise<FileDiff> {
    const { filename, status } = file
    const extension = filename.split('.').pop()
    if (!extension || !extensionToSrcFormat[extension]) {
        throw Error(
            `Unsupported extension. Given ${extension}, was expecting ${Object.keys(
                extensionToSrcFormat
            )}`
        )
    }

    if (status === 'modified') {
        const beforeBlob = await downloadFile(
            github,
            owner,
            repo,
            parentSha,
            filename
        )
        const before = await convert(kittycad, beforeBlob, extension)
        const afterBlob = await downloadFile(github, owner, repo, sha, filename)
        const after = await convert(kittycad, afterBlob, extension)
        return { before, after }
    }

    if (status === 'added') {
        const blob = await downloadFile(github, owner, repo, sha, filename)
        const after = await convert(kittycad, blob, extension)
        return { after }
    }

    if (status === 'removed') {
        const blob = await downloadFile(
            github,
            owner,
            repo,
            parentSha,
            filename
        )
        const before = await convert(kittycad, blob, extension)
        return { before }
    }

    throw Error(`Unsupported status: ${status}`)
}

export async function getFileBlob(
    github: Octokit,
    kittycad: Client,
    owner: string,
    repo: string,
    sha: string,
    filename: string
): Promise<FileBlob> {
    const extension = filename.split('.').pop()
    if (!extension || !extensionToSrcFormat[extension]) {
        throw Error(
            `Unsupported extension. Given ${extension}, was expecting ${Object.keys(
                extensionToSrcFormat
            )}`
        )
    }

    const rawBlob = await downloadFile(github, owner, repo, sha, filename)
    const blob = await convert(kittycad, rawBlob, extension)
    return { blob }
}
