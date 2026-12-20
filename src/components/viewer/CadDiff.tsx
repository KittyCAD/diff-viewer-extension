import React, { useEffect, useState } from 'react'
import '@react-three/fiber'
import { Box, useTheme, TabNav, Octicon } from '@primer/react'
import { FileDiff, MessageIds } from '../../chrome/types'
import { decodeMesh, encodeMesh } from '../../chrome/mesh'
import { Viewer3D } from './Viewer3D'
import { BufferGeometry, Sphere } from 'three'
import { WireframeColors, WireframeModel } from './WireframeModel'
import { useRef } from 'react'
import { CombinedModel } from './CombinedModel'
import { BeakerIcon } from '@primer/octicons-react'
import { LegendBox, LegendLabel } from './Legend'
import {
    getCommonSphere,
    loadComparison,
    loadGeometry,
} from '../../utils/three'
import { OrbitControls } from 'three-stdlib'
import { RecenterButton } from './RecenterButton'
import { ErrorMessage } from './ErrorMessage'
import { Loading } from '../Loading'

function Viewer3D2Up({
    beforeGeometry,
    afterGeometry,
    boundingSphere,
}: {
    beforeGeometry?: BufferGeometry
    afterGeometry?: BufferGeometry
    boundingSphere?: Sphere
}) {
    const beforeControlsRef = useRef<OrbitControls | null>(null)
    const afterControlsRef = useRef<OrbitControls | null>(null)
    const [controlsAltered, setControlsAltered] = useState(false)
    const { theme } = useTheme()
    const beforeColors: WireframeColors = {
        face: theme?.colors.fg.default,
        edge: theme?.colors.danger.muted,
        dashEdge: theme?.colors.danger.subtle,
    }
    const afterColors: WireframeColors = {
        face: theme?.colors.fg.default,
        edge: theme?.colors.success.muted,
        dashEdge: theme?.colors.success.subtle,
    }
    return (
        <>
            {beforeGeometry && (
                <Box flexGrow={1} minWidth={0} backgroundColor="danger.subtle">
                    <Viewer3D
                        geometry={beforeGeometry}
                        boundingSphere={boundingSphere}
                        controlsRef={beforeControlsRef}
                        onControlsAltered={() =>
                            !controlsAltered && setControlsAltered(true)
                        }
                    >
                        <WireframeModel
                            geometry={beforeGeometry}
                            boundingSphere={boundingSphere}
                            colors={beforeColors}
                        />
                    </Viewer3D>
                </Box>
            )}
            {afterGeometry && (
                <Box
                    flexGrow={1}
                    minWidth={0}
                    backgroundColor="success.subtle"
                    borderLeftWidth={1}
                    borderLeftColor="border.default"
                    borderLeftStyle="solid"
                >
                    <Viewer3D
                        geometry={afterGeometry}
                        boundingSphere={boundingSphere}
                        controlsRef={afterControlsRef}
                        onControlsAltered={() =>
                            !controlsAltered && setControlsAltered(true)
                        }
                    >
                        <WireframeModel
                            geometry={afterGeometry}
                            boundingSphere={boundingSphere}
                            colors={afterColors}
                        />
                    </Viewer3D>
                </Box>
            )}
            {controlsAltered && (
                <RecenterButton
                    onClick={() => {
                        afterControlsRef.current?.reset()
                        beforeControlsRef.current?.reset()
                        setControlsAltered(false)
                    }}
                />
            )}
        </>
    )
}

function Viewer3DCombined({
    comparison,
    beforeGeometry,
    afterGeometry,
    boundingSphere,
}: {
    comparison?: Float32Array[]
    beforeGeometry: BufferGeometry
    afterGeometry: BufferGeometry
    boundingSphere: Sphere
}) {
    const controlsRef = useRef<OrbitControls | null>(null)
    const [controlsAltered, setControlsAltered] = useState(false)
    const [showUnchanged, setShowUnchanged] = useState(true)
    const [showAdditions, setShowAdditions] = useState(true)
    const [showDeletions, setShowDeletions] = useState(true)
    const [localParts, setParts] = useState<Float32Array[] | null>()

    useEffect(() => {
        if (comparison) return
        let port: chrome.runtime.Port | undefined
        let cancelled = false
        const cleanup = () => {
            cancelled = true
            clearTimeout(timeout)
            port?.disconnect()
        }
        const finish = (parts: Float32Array[] | null) => {
            if (cancelled) return
            cleanup()
            setParts(parts)
        }
        const timeout = setTimeout(() => finish(null), 30000)
        async function start() {
            const id = MessageIds.PrepareCombined
            const response = await chrome.runtime.sendMessage({ id })
            if (cancelled) return
            if (response?.error) return finish(null)
            port = chrome.runtime.connect({ name: id })
            port.onDisconnect.addListener(() => finish(null))
            port.onMessage.addListener((data: string[]) =>
                finish(data.map(decodeMesh))
            )
            port.postMessage([
                encodeMesh(beforeGeometry.attributes.position.array),
                encodeMesh(afterGeometry.attributes.position.array),
            ])
        }
        start().catch(() => finish(null))
        return cleanup
    }, [beforeGeometry, afterGeometry, comparison])

    const parts = comparison ?? localParts

    if (parts === null)
        return (
            <ErrorMessage message="Combined view unavailable. Switch back to 2-up." />
        )
    if (!parts) return <Loading />
    return (
        <>
            <Viewer3D
                geometry={beforeGeometry}
                boundingSphere={boundingSphere}
                controlsRef={controlsRef}
                onControlsAltered={() =>
                    !controlsAltered && setControlsAltered(true)
                }
            >
                <CombinedModel
                    parts={parts}
                    boundingSphere={boundingSphere}
                    showUnchanged={showUnchanged}
                    showAdditions={showAdditions}
                    showDeletions={showDeletions}
                />
            </Viewer3D>
            <LegendBox>
                <LegendLabel
                    text="Unchanged"
                    color="neutral"
                    enabled={showUnchanged}
                    onChange={enabled => setShowUnchanged(enabled)}
                />
                <LegendLabel
                    text={comparison ? 'New' : 'Additions'}
                    color="success"
                    enabled={showAdditions}
                    onChange={enabled => setShowAdditions(enabled)}
                />
                <LegendLabel
                    text={comparison ? 'Old' : 'Deletions'}
                    color="danger"
                    enabled={showDeletions}
                    onChange={enabled => setShowDeletions(enabled)}
                />
            </LegendBox>
            {controlsAltered && (
                <RecenterButton
                    onClick={() => {
                        controlsRef.current?.reset()
                        setControlsAltered(false)
                    }}
                />
            )}
        </>
    )
}

export function CadDiff({
    before,
    after,
    comparison,
}: FileDiff): React.ReactElement {
    const [showCombined, setShowCombined] = useState(false)
    const [model, setModel] = useState<{
        beforeGeometry?: BufferGeometry
        afterGeometry?: BufferGeometry
        parts?: Float32Array[]
    } | null>()
    useEffect(() => {
        let active = true
        async function load() {
            if (comparison) return loadComparison(comparison)
            return {
                beforeGeometry: before ? loadGeometry(before) : undefined,
                afterGeometry: after ? loadGeometry(after) : undefined,
            }
        }
        setModel(undefined)
        load().then(
            result => {
                if (active) setModel(result)
            },
            () => {
                if (active) setModel(null)
            }
        )
        return () => {
            active = false
        }
    }, [before, after, comparison])

    const { beforeGeometry, afterGeometry, parts } = model ?? {}
    const boundingSphere = React.useMemo(
        () =>
            beforeGeometry && afterGeometry
                ? getCommonSphere(beforeGeometry, afterGeometry)
                : ((beforeGeometry ?? afterGeometry)?.boundingSphere ??
                  undefined),
        [beforeGeometry, afterGeometry]
    )
    if (model === undefined) return <Loading />
    return (
        <>
            {(beforeGeometry || afterGeometry) && (
                <Box
                    display="flex"
                    height={300}
                    overflow="hidden"
                    minWidth={0}
                    position="relative"
                >
                    {beforeGeometry &&
                        afterGeometry &&
                        boundingSphere &&
                        showCombined && (
                            <Viewer3DCombined
                                comparison={parts}
                                beforeGeometry={beforeGeometry}
                                afterGeometry={afterGeometry}
                                boundingSphere={boundingSphere}
                            />
                        )}
                    {!showCombined && (
                        <Viewer3D2Up
                            beforeGeometry={beforeGeometry}
                            afterGeometry={afterGeometry}
                            boundingSphere={boundingSphere}
                        />
                    )}
                </Box>
            )}
            {beforeGeometry && afterGeometry && boundingSphere && (
                <Box
                    pt={2}
                    backgroundColor="canvas.default"
                    borderTopWidth={1}
                    borderTopColor="border.default"
                    borderTopStyle="solid"
                    borderBottomLeftRadius={6}
                    borderBottomRightRadius={6}
                    overflow="hidden"
                >
                    <TabNav
                        aria-label="Rich diff types"
                        sx={{
                            display: 'block',
                            marginX: 'auto',
                            marginBottom: '-1px',
                            width: 'fit-content',
                        }}
                    >
                        <TabNav.Link
                            selected={!showCombined}
                            onClick={() => setShowCombined(false)}
                            sx={{ cursor: 'pointer' }}
                        >
                            2-up
                        </TabNav.Link>
                        <TabNav.Link
                            className="kittycad-combined-button"
                            selected={showCombined}
                            onClick={() => setShowCombined(true)}
                            sx={{ cursor: 'pointer' }}
                        >
                            Combined
                            <Octicon
                                icon={BeakerIcon}
                                color="fg.muted"
                                sx={{ pl: 1 }}
                                aria-label="Experimental"
                            />
                        </TabNav.Link>
                    </TabNav>
                </Box>
            )}
            {!beforeGeometry && !afterGeometry && <ErrorMessage />}
        </>
    )
}
