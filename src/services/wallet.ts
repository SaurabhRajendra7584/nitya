import {NativeModules, Platform} from 'react-native';

interface WalletNative {
  open(addExpense: boolean): Promise<boolean>;
  addExpenseWithNote?(note: string): Promise<boolean>;
}

const native: WalletNative | undefined = NativeModules.Wallet;

/** Whether this build has the Wallet (expense tracker) screen. Android only. */
export const walletAvailable = Platform.OS === 'android' && native !== undefined;

/** Opens the Wallet screen, optionally straight into "add expense". */
export async function openWallet(addExpense = false): Promise<void> {
  if (!native) {
    return;
  }
  try {
    await native.open(addExpense);
  } catch (err) {
    console.error('Failed to open wallet', err);
  }
}

/** Opens "add expense" in the Wallet with the note pre-filled (e.g. a task's title). */
export async function openWalletExpense(note: string): Promise<void> {
  if (!native?.addExpenseWithNote) {
    return openWallet(true);
  }
  try {
    await native.addExpenseWithNote(note);
  } catch (err) {
    console.error('Failed to open wallet', err);
  }
}
