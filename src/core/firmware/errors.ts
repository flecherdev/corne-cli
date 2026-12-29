export type FirmwareErrorCode =
  | 'QMK_HOME_NOT_FOUND'
  | 'QMK_CLI_NOT_FOUND'
  | 'INVALID_KEYMAP'
  | 'INVALID_TARGET'
  | 'COMPILE_FAILED'
  | 'UF2_NOT_FOUND'
  | 'BOOTLOADER_NOT_FOUND'
  | 'FLASH_FAILED';

export class FirmwareError extends Error {
  constructor(readonly code: FirmwareErrorCode, message: string) {
    super(message);
    this.name = 'FirmwareError';
  }
}
