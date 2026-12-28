import { shell } from 'electron'
import { IpcMainInvokeEvent } from 'electron/utility'
import { LOG_FILE_NAME_PATTERN } from '../../constants/logging'
import { LogService } from '../../services/app/LogService'

export class ShowLogFileInFolderHandler {
  constructor(private readonly logService: LogService) {}

  handle = async (_event: IpcMainInvokeEvent, name: string): Promise<void> => {
    if (typeof name !== 'string' || !LOG_FILE_NAME_PATTERN.test(name)) {
      throw new Error('Invalid log file name')
    }
    const filePath = await this.logService.getFilePath(name)
    shell.showItemInFolder(filePath)
  }
}
