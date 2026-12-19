import { Client, users } from '@kittycad/lib'
import { Octokit } from '@octokit/rest'
import { Message, MessageIds, MessageResponse } from './types'
import {
    getStorageGithubToken,
    getStorageKittycadToken,
    setStorageGithubToken,
    setStorageKittycadToken,
} from './storage'
import { getFileBlob, getFileDiff } from './diff'

// Multiple files can enter Combined while the single offscreen document loads.
// Share the entire check-and-create operation until its scripts are ready.
let preparing: Promise<void> | undefined

async function prepareCombined() {
    const contexts = await chrome.runtime.getContexts({
        contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
    })
    if (!contexts.length) {
        await chrome.offscreen.createDocument({
            url: 'combined.html',
            reasons: [chrome.offscreen.Reason.WORKERS],
            justification:
                'Run cancellable CAD comparisons outside the GitHub page',
        })
    }
}

// Chrome can start a fresh worker for any message, including the first preview
// after idle. Resolve credentials as part of that request.
async function handleMessage(message: Message): Promise<MessageResponse> {
    switch (message.id) {
        case MessageIds.PrepareCombined:
            return (preparing ??= prepareCombined().finally(() => {
                preparing = undefined
            }))
        case MessageIds.SaveGithubToken:
            return setStorageGithubToken(message.data.token)
        case MessageIds.SaveKittycadToken:
            return setStorageKittycadToken(message.data.token)
        case MessageIds.GetKittycadUser: {
            const client = new Client(await getStorageKittycadToken())
            const user = await users.get_user_self({ client })
            if ('error_code' in user || !user.email)
                throw Error('Invalid Zoo token')
            return user
        }
    }

    const github = new Octokit({ auth: await getStorageGithubToken() })
    switch (message.id) {
        case MessageIds.GetGithubUser:
            return (await github.rest.users.getAuthenticated()).data
        case MessageIds.GetGithubPullFiles: {
            const { owner, repo, pull } = message.data
            return github.paginate(github.rest.pulls.listFiles, {
                owner,
                repo,
                pull_number: pull,
                per_page: 100,
            })
        }
        case MessageIds.GetGithubPull: {
            const { owner, repo, pull } = message.data
            return (
                await github.rest.pulls.get({ owner, repo, pull_number: pull })
            ).data
        }
        case MessageIds.GetGithubCommit: {
            const { owner, repo, sha } = message.data
            return (
                await github.rest.repos.getCommit({ owner, repo, ref: sha })
            ).data
        }
        case MessageIds.GetFileDiff: {
            const { owner, repo, sha, parentSha, file } = message.data
            const kittycad = new Client(await getStorageKittycadToken())
            return getFileDiff(
                github,
                kittycad,
                owner,
                repo,
                sha,
                parentSha,
                file
            )
        }
        case MessageIds.GetFileBlob: {
            const { owner, repo, sha, filename } = message.data
            const kittycad = new Client(await getStorageKittycadToken())
            return getFileBlob(github, kittycad, owner, repo, sha, filename)
        }
    }
}

chrome.runtime.onMessage.addListener(
    (message: Message, _sender, sendResponse) => {
        handleMessage(message).then(sendResponse, error =>
            sendResponse({ error })
        )
        return true
    }
)
