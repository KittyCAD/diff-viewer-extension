import React from 'react'
import { CadDiffPage } from '../components/viewer/CadDiffPage'
import { CadBlobPage } from '../components/viewer/CadBlobPage'
import { Commit, DiffEntry, MessageIds, Pull } from './types'
import {
    getGithubPullUrlParams,
    mapInjectableDiffElements,
    getGithubCommitUrlParams,
    createReactRoot,
    getGithubBlobUrlParams,
    getGithubCommitWithinPullUrlParams,
    getGithubColorMode,
} from './web'
import gitHubInjection from 'github-injection'
import { isFilenameSupported } from './diff'

const root = createReactRoot(document)

async function injectDiff(
    owner: string,
    repo: string,
    sha: string,
    parentSha: string,
    files: DiffEntry[],
    document: Document
) {
    const map = mapInjectableDiffElements(document, files)
    const colorMode = getGithubColorMode(document)
    const cadDiffPage = React.createElement(CadDiffPage, {
        owner,
        repo,
        sha,
        parentSha,
        map,
        colorMode,
    })
    root.render(cadDiffPage)
}

let blobObserver: MutationObserver | undefined

function syncBlob() {
    blobObserver?.disconnect()
    const { origin, pathname } = window.location
    const params = getGithubBlobUrlParams(origin + pathname)
    if (!params || !isFilenameSupported(params.filename)) {
        if (blobObserver) root.render(null)
        blobObserver = undefined
        return
    }

    // GitHub can replace the server-rendered file after soft-nav:react-done.
    // Reattach the same model only when its container has been detached.
    let element: HTMLElement | null | undefined
    const attach = () => {
        if (element?.isConnected) return
        element = document.querySelector<HTMLElement>(
            '.react-blob-view-header-sticky'
        )?.parentElement
        if (!element) return

        root.render(
            React.createElement(CadBlobPage, {
                key: pathname,
                ...params,
                element,
                colorMode: getGithubColorMode(document),
            })
        )
    }
    blobObserver = new MutationObserver(attach)
    blobObserver.observe(document.body, { childList: true, subtree: true })
    attach()
}

async function injectPullDiff(
    owner: string,
    repo: string,
    pull: number,
    document: Document
) {
    const filesResponse = await chrome.runtime.sendMessage({
        id: MessageIds.GetGithubPullFiles,
        data: { owner, repo, pull },
    })
    if ('error' in filesResponse) throw filesResponse.error
    const files = filesResponse as DiffEntry[]
    const pullDataResponse = await chrome.runtime.sendMessage({
        id: MessageIds.GetGithubPull,
        data: { owner, repo, pull },
    })
    if ('error' in pullDataResponse) throw pullDataResponse.error
    const pullData = pullDataResponse as Pull
    const sha = pullData.head.sha
    const parentSha = pullData.base.sha
    await injectDiff(owner, repo, sha, parentSha, files, document)
}

async function injectCommitDiff(
    owner: string,
    repo: string,
    sha: string,
    document: Document
) {
    const response = await chrome.runtime.sendMessage({
        id: MessageIds.GetGithubCommit,
        data: { owner, repo, sha },
    })
    if ('error' in response) throw response.error
    const commit = response as Commit
    if (!commit.files) throw Error('Found no file changes in commit')
    if (!commit.parents.length) throw Error('Found no commit parent')
    const parentSha = commit.parents[0].sha
    await injectDiff(owner, repo, sha, parentSha, commit.files, document)
}

async function run() {
    syncBlob()
    const url = window.location.href
    const pullParams = getGithubPullUrlParams(url)
    if (pullParams) {
        const { owner, repo, pull } = pullParams
        console.log('Found PR diff: ', owner, repo, pull)
        await injectPullDiff(owner, repo, pull, window.document)
        return
    }

    const commitParams = getGithubCommitUrlParams(url)
    if (commitParams) {
        const { owner, repo, sha } = commitParams
        console.log('Found commit diff: ', owner, repo, sha)
        await injectCommitDiff(owner, repo, sha, window.document)
        return
    }

    const commitWithinPullParams = getGithubCommitWithinPullUrlParams(url)
    if (commitWithinPullParams) {
        const { owner, repo, pull, sha } = commitWithinPullParams
        console.log('Found commit diff within pull: ', owner, repo, pull, sha)
        // TODO: understand if more things are needed here for this special case
        await injectCommitDiff(owner, repo, sha, window.document)
        return
    }
}

function waitForLateDiffNodes(callback: () => void) {
    // Containers holding diff nodes, in which new nodes might be added
    // Inspired from https://github.com/OctoLinker/OctoLinker/blob/55e1efdad91453846b83db1192a157694ee3438c/packages/core/app.js#L57-L109
    const elements = [
        ...document.getElementsByClassName('js-diff-load-container'),
        ...document.getElementsByClassName('js-diff-progressive-container'),
    ]
    const observer = new MutationObserver(records => {
        records.forEach(record => {
            if (record.addedNodes.length > 0) {
                console.log('Re-running, as new nodes were added')
                callback()
            }
        })
    })
    elements.forEach(element => {
        observer.observe(element, {
            childList: true,
        })
    })
}

gitHubInjection(() => {
    run()
    waitForLateDiffNodes(() => run())
})

// Sidebar clicks and history traversal can finish without PJAX or Turbo.
document.addEventListener('soft-nav:react-done', syncBlob)
