import React from 'react'
import { getInitials } from '../lib/storage'

interface AvatarProps {
  name: string
  photoUrl?: string
  color: string
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  ringColor?: string
}

const SIZES: Record<NonNullable<AvatarProps['size']>, { px: number; font: number }> = {
  xs: { px: 24, font: 10 },
  sm: { px: 34, font: 12 },
  md: { px: 46, font: 15 },
  lg: { px: 64, font: 22 },
  xl: { px: 82, font: 28 },
}

export const Avatar: React.FC<AvatarProps> = ({
  name,
  photoUrl,
  color,
  size = 'md',
  ringColor,
}) => {
  const { px, font } = SIZES[size]
  return (
    <div
      className="avatar"
      style={{
        width: px,
        height: px,
        fontSize: font,
        background: photoUrl ? '#1e293b' : `linear-gradient(135deg, ${color}, ${color}cc)`,
        boxShadow: ringColor ? `0 0 0 2px #121620, 0 0 0 4px ${ringColor}` : undefined,
      }}
      title={name}
    >
      {photoUrl ? <img src={photoUrl} alt={name} /> : getInitials(name)}
    </div>
  )
}
