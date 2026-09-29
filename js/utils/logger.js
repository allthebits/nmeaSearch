/* js/utils/logger.js */

/**
 * Centralized logger for the application to ensure consistent
 * log formatting and easy debugging.
 */
const LogLevel = {
  INFO: 'INFO',
  WARN: 'WARN',
  ERROR: 'ERROR',
  DEBUG: 'DEBUG'
};

export const logger = {
  info: (msg, data = '') => logger._log(LogLevel.INFO, msg, data),
  warn: (msg, data = '') => logger._log(LogLevel.WARN, msg, data),
  error: (msg, data = '') => logger._log(LogLevel.ERROR, msg, data),
  debug: (msg, data = '') => logger._log(LogLevel.DEBUG, msg, data),

  _log: (level, msg, data) => {
    const timestamp = new Date().toLocaleTimeString();
    const color = {
      [LogLevel.INFO]: 'color: #0d6efd',
      [LogLevel.WARN]: 'color: #ffc107',
      [LogLevel.ERROR]: 'color: #dc3545',
      [LogLevel.DEBUG]: 'color: #6c757d'
    }[level];

    console.log(
      `%c[${timestamp}] [${level}] ${msg}`,
      color,
      data
    );
  }
};
