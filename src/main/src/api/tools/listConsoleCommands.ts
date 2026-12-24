import type { IpcMainInvokeEvent } from 'electron/utility'
import { ConsoleService } from '../../services/app/ConsoleService'
import type { ConsoleCommandInfo } from '../../types/Console'

export class ListConsoleCommandsHandler {
  private consoleService: ConsoleService

  constructor(consoleService: ConsoleService) {
    this.consoleService = consoleService
  }

  handle = async (_event: IpcMainInvokeEvent): Promise<ConsoleCommandInfo[]> => {
    return this.consoleService.listCommands()
  }
}
