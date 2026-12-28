import { IpcMainInvokeEvent } from 'electron/utility'
import { LOG_FILE_NAME_PATTERN } from '../../constants/logging'
import { LogService } from '../../services/app/LogService'
import { LogFileContent } from '../../types/Log'

export class GetLogFileHandler {
  constructor(private readonly logService: LogService) {}

  handle = async (_event: IpcMainInvokeEvent, name: string): Promise<LogFileContent> => {
    if (typeof name !== 'string' || !LOG_FILE_NAME_PATTERN.test(name)) {
      throw new Error('Invalid log file name')
    }
    return this.logService.readLogFile(name)
  }
}
