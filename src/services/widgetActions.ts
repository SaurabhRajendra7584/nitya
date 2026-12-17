import {NativeModules, Platform} from 'react-native';
import {getTaskById} from '../db/database';
import {markTaskDone} from './taskActions';
import {syncWidget} from './widget';

const native: {takePendingDone(): Promise<number[]>} | undefined = NativeModules.TaskWidget;

/**
 * Completes tasks that were ticked on the home-screen widget. Runs from a headless
 * task right after the tap, and again on app start in case that could not run.
 * Returns how many tasks were completed.
 */
export async function applyPendingWidgetActions(): Promise<number> {
  if (Platform.OS !== 'android' || !native?.takePendingDone) {
    return 0;
  }
  let done = 0;
  try {
    const ids = await native.takePendingDone();
    for (const id of ids) {
      const task = await getTaskById(id);
      // Skip anything already completed in the app (or deleted) since the tap.
      if (task && task.status !== 'done') {
        await markTaskDone(id);
        done += 1;
      }
    }
  } catch (err) {
    console.warn('Applying widget actions failed', err);
  }
  await syncWidget();
  return done;
}
