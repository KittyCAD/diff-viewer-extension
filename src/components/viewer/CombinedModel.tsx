import { useTheme } from '@primer/react'
import { Sphere } from 'three'
import { BaseModel } from './BaseModel'

type CombinedModelProps = {
    parts: Float32Array[]
    boundingSphere: Sphere
    showUnchanged: boolean
    showAdditions: boolean
    showDeletions: boolean
}

export function CombinedModel({
    parts,
    boundingSphere,
    showUnchanged,
    showAdditions,
    showDeletions,
}: CombinedModelProps) {
    const { theme } = useTheme()
    const colors = [
        theme?.colors.fg.muted,
        theme?.colors.success.muted,
        theme?.colors.danger.muted,
    ]
    const visible = [showUnchanged, showAdditions, showDeletions]

    return (
        <BaseModel boundingSphere={boundingSphere}>
            {parts.map((positions, i) => (
                <mesh key={i} visible={visible[i]}>
                    <meshPhongMaterial
                        color={colors[i]}
                        transparent
                        flatShading
                        opacity={i === 0 ? 0.8 : 1}
                    />
                    <bufferGeometry>
                        <bufferAttribute
                            attach="attributes-position"
                            args={[positions, 3]}
                        />
                    </bufferGeometry>
                </mesh>
            ))}
        </BaseModel>
    )
}
