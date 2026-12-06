import type { RawQspEngine } from "./instances.ts";

/** Both WASM SDKs combine writing $USRTXT with dispatching the $USERCOM array.
 * Native dispatch stops at the first empty entry. Park the first handler at the
 * end of its own array for a draft write, keeping game strings out of executable
 * code and preserving named indexes and subsequent handlers.
 */
export async function setInputText(raw: RawQspEngine, text: string, current: () => boolean) {
  const size = raw.readVariableSize("usercom");
  if (!size) return raw.updateUserInput(text);

  let trapped = false;
  try {
    // Let QSP test the entry: the legacy JS getter reports code literals as empty.
    await raw.execCode("if $usercom[0] <> '': $usercom[] = $usercom[0] & $usercom[0] = ''", false);
    if (current()) await raw.updateUserInput(text);
  } catch (error) {
    trapped = error instanceof WebAssembly.RuntimeError;
    throw error;
  } finally {
    if (!trapped && current() && raw.readVariableSize("usercom") > size) {
      await raw.execCode(
        "$usercom[0] = $usercom[] & killvar 'usercom', arrsize('usercom') - 1",
        false,
      );
    }
  }
}
