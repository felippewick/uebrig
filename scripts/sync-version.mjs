#!/usr/bin/env node
/**
 * Single source of truth: package.json "version".
 * - tauri.conf.json points at ../package.json (Tauri reads it natively)
 * - Cargo.toml must stay in sync (Cargo requires a literal version)
 *
 * Usage:
 *   node scripts/sync-version.mjs          # write Cargo.toml if needed
 *   node scripts/sync-version.mjs --check  # exit 1 if out of sync
 *   node scripts/sync-version.mjs --watch  # sync whenever package.json changes
 */
import { readFileSync, watch, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const packageJsonPath = join(root, 'package.json')
const cargoPath = join(root, 'src-tauri', 'Cargo.toml')
const checkOnly = process.argv.includes('--check')
const watchMode = process.argv.includes('--watch')

function readPackageVersion() {
  const version = JSON.parse(readFileSync(packageJsonPath, 'utf8')).version
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(version)) {
    throw new Error(`Invalid package.json version: ${JSON.stringify(version)}`)
  }
  return version
}

function syncVersion({ quiet = false } = {}) {
  const version = readPackageVersion()
  const cargo = readFileSync(cargoPath, 'utf8')
  const lines = cargo.split('\n')

  let inPackage = false
  let cargoVersion = null
  let versionLine = -1
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (line.startsWith('[')) {
      inPackage = line.trim() === '[package]'
      continue
    }
    if (inPackage && /^version\s*=/.test(line)) {
      const match = line.match(/^version\s*=\s*"([^"]+)"/)
      cargoVersion = match?.[1] ?? null
      versionLine = i
      break
    }
  }

  if (versionLine < 0) {
    throw new Error('Could not find [package].version in src-tauri/Cargo.toml')
  }

  if (cargoVersion === version) {
    if (!quiet && !checkOnly) {
      console.log(`version ${version} (package.json ↔ Cargo.toml)`)
    }
    return { changed: false, version }
  }

  if (checkOnly) {
    throw new Error(
      `Version mismatch: package.json=${version} Cargo.toml=${cargoVersion}. Run: npm run version:sync`,
    )
  }

  lines[versionLine] = `version = "${version}"`
  writeFileSync(cargoPath, lines.join('\n'))
  console.log(`Synced Cargo.toml version: ${cargoVersion} → ${version}`)
  return { changed: true, version }
}

if (watchMode) {
  let timer = null
  const run = () => {
    try {
      syncVersion({ quiet: true })
    } catch (error) {
      console.error(error instanceof Error ? error.message : error)
    }
  }

  run()
  console.log(`Watching ${packageJsonPath} for version changes…`)
  watch(packageJsonPath, () => {
    clearTimeout(timer)
    // Editors often write twice on save; debounce.
    timer = setTimeout(run, 100)
  })
} else {
  try {
    syncVersion()
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  }
}
