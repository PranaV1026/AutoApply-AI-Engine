'use strict';

const winston = require('winston');

const { combine, timestamp, json, colorize, simple, errors } = winston.format;

/**
 * Creates a structured Winston logger for the given service name.
 *
 * In production (NODE_ENV=production) the console transport emits newline-
 * delimited JSON. In all other environments it emits colorized, human-readable
 * output. Either way every log line carries `timestamp` and `service` fields.
 *
 * Child loggers with a correlation-id can be created via:
 *   const childLogger = logger.child({ correlationId: req.id });
 *
 * @param {string} serviceName - Identifies the service in every log line.
 * @returns {winston.Logger}
 */
function createLogger(serviceName) {
  const isProduction = process.env.NODE_ENV === 'production';

  const baseFormat = combine(
    errors({ stack: true }),
    timestamp({ format: 'YYYY-MM-DDTHH:mm:ss.SSSZ' }),
    winston.format((info) => {
      info.service = serviceName;
      return info;
    })()
  );

  const consoleTransport = isProduction
    ? new winston.transports.Console({
        format: combine(baseFormat, json()),
      })
    : new winston.transports.Console({
        format: combine(
          baseFormat,
          colorize({ all: true }),
          simple()
        ),
      });

  const logger = winston.createLogger({
    level: process.env.LOG_LEVEL || (isProduction ? 'info' : 'debug'),
    transports: [consoleTransport],
    // Prevent winston from exiting on uncaught exceptions automatically;
    // the application owns that decision.
    exitOnError: false,
  });

  return logger;
}

// Default logger instance exported for convenience.
const logger = createLogger('app');

module.exports = { createLogger, logger };
