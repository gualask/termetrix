export interface LoggerPort {
	error(message: string, cause: unknown): void;
	warn(message: string): void;
	info(message: string): void;
	debug(message: string): void;
}

export const noopLogger: LoggerPort = {
	error: () => {},
	warn: () => {},
	info: () => {},
	debug: () => {},
};
