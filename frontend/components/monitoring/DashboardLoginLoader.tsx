'use client'

import Image from 'next/image'

import styles from './DashboardLoginLoader.module.css'

interface Props {
  leaving: boolean
}

export default function DashboardLoginLoader({ leaving }: Props) {
  return (
    <div className={`${styles.overlay} ${leaving ? styles.leaving : ''}`} role="status" aria-live="polite" aria-label="Loading the factory dashboard">
      <div className={styles.content}>
        <div className={styles.imageFrame}>
          <Image
            className={styles.image}
            src="/LoadingScreen.png"
            alt="Aerial view of Kalleh Amol Dairy Factory"
            fill
            priority
            sizes="(max-width: 720px) 94vw, 82vw"
          />
        </div>
        <div className={styles.message}>
          <strong>Please wait a few seconds</strong>
          <span className={styles.loadingLine}>
            <i className={styles.spinner} aria-hidden="true" />
            Loading factory dashboard
            <span className={styles.dots} aria-hidden="true"><i /><i /><i /></span>
          </span>
        </div>
      </div>
    </div>
  )
}
