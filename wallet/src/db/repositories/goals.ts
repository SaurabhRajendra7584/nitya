import { db } from '../db'
import type { Goal } from '../../types'

export function listGoals(): Promise<Goal[]> {
  return db.goals.orderBy('id').toArray()
}

export function createGoal(input: { name: string; targetMinor: number; deadline: string | null }): Promise<number> {
  const now = Date.now()
  return db.goals.add({ ...input, name: input.name.trim(), savedMinor: 0, createdAt: now, updatedAt: now } as Goal)
}

export function updateGoal(id: number, changes: Partial<Pick<Goal, 'name' | 'targetMinor' | 'deadline'>>): Promise<number> {
  return db.goals.update(id, { ...changes, ...(changes.name !== undefined ? { name: changes.name.trim() } : {}), updatedAt: Date.now() })
}

/** Adds (or, if negative, takes out) money; the saved amount never goes below zero. */
export async function addToGoal(id: number, deltaMinor: number): Promise<void> {
  await db.transaction('rw', db.goals, async () => {
    const goal = await db.goals.get(id)
    if (!goal) return
    await db.goals.update(id, { savedMinor: Math.max(0, goal.savedMinor + deltaMinor), updatedAt: Date.now() })
  })
}

/** Deletes and returns the row so the caller can offer an Undo. */
export async function deleteGoal(id: number): Promise<Goal | undefined> {
  return db.transaction('rw', db.goals, async () => {
    const goal = await db.goals.get(id)
    await db.goals.delete(id)
    return goal
  })
}

export async function restoreGoal(goal: Goal): Promise<void> {
  await db.goals.put(goal)
}
