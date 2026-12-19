import React, { useState } from 'react'
import '@react-three/fiber'
import { Box, Text, useTheme } from '@primer/react'
import { FileBlob } from '../../chrome/types'
import { Viewer3D } from './Viewer3D'
import { Loading } from '../Loading'
import { WireframeColors, WireframeModel } from './WireframeModel'
import { useRef } from 'react'
import { useGeometry } from '../../utils/three'
import { OrbitControls } from 'three-stdlib'
import { RecenterButton } from './RecenterButton'
import { ErrorMessage } from './ErrorMessage'

export function CadBlob({ blob }: FileBlob): React.ReactElement {
    const geometry = useGeometry(blob)
    const boundingSphere = geometry?.boundingSphere ?? undefined
    const controlsRef = useRef<OrbitControls | null>(null)
    const [controlsAltered, setControlsAltered] = useState(false)
    const { theme } = useTheme()
    const colors: WireframeColors = {
        face: theme?.colors.fg.default,
        edge: theme?.colors.fg.muted,
        dashEdge: theme?.colors.fg.subtle,
    }
    if (blob && geometry === undefined) return <Loading />
    return (
        <>
            {geometry && (
                <Box position="relative">
                    <Box height={500} backgroundColor="canvas.subtle">
                        <Viewer3D
                            geometry={geometry}
                            boundingSphere={boundingSphere}
                            controlsRef={controlsRef}
                            onControlsAltered={() =>
                                !controlsAltered && setControlsAltered(true)
                            }
                        >
                            <WireframeModel
                                geometry={geometry}
                                boundingSphere={boundingSphere}
                                colors={colors}
                            />
                        </Viewer3D>
                    </Box>
                    {controlsAltered && (
                        <RecenterButton
                            onClick={() => {
                                controlsRef.current?.reset()
                                setControlsAltered(false)
                            }}
                        />
                    )}
                </Box>
            )}
            {!geometry && <ErrorMessage />}
        </>
    )
}
