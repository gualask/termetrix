/** Bounds I/O and memory consumption for the LOC application. */
export const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024;

export const DEFAULT_LOC_CONCURRENCY = 4;
export const MAX_LOC_CONCURRENCY = 16;

/**
 * Number of files per directory read/counted in parallel.
 * Bounds peak memory: up to `LOC_FILE_BATCH_SIZE * MAX_FILE_SIZE_BYTES` bytes of
 * file content in flight per concurrent directory worker.
 */
export const LOC_FILE_BATCH_SIZE = 8;
