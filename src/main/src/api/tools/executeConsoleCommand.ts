import type { IpcMainInvokeEvent } from 'electron/utility'
import { ConsoleService } from '../../services/app/ConsoleService'
import type { ConsoleExecuteResult } from '../../types/Console'

export class ExecuteConsoleCommandHandler {
  private consoleService: ConsoleService

  constructor(consoleService: ConsoleService) {
    this.consoleService = consoleService
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string | null,
    line: string,
    password?: string,
  ): Promise<ConsoleExecuteResult> => {
    return this.consoleService.execute(walletId, line, password)
  }
}
