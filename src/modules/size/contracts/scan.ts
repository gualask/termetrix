interface ScanMetadata {
	/** Timestamp when scan started */
	startTime: number;
	/** Timestamp when scan completed */
	endTime: number;
	/** Duration in milliseconds */
	duration: number;
	/** Number of directories scanned */
	directoriesScanned: number;
}

/** The limits that can stop a scan, each with the scan option that raises it. */
export const SCAN_LIMIT_OPTIONS = {
	time_limit: 'maxDurationSeconds',
	dir_limit: 'maxDirectories',
} as const;

export type ScanLimit = keyof typeof SCAN_LIMIT_OPTIONS;

export type ScanIncompleteReason = 'cancelled' | ScanLimit;

/** False for a cancelled scan: no option would have let it finish. */
export function isScanLimit(reason: ScanIncompleteReason | undefined): reason is ScanLimit {
	return reason !== undefined && reason in SCAN_LIMIT_OPTIONS;
}

export interface ScanResult {
	/** Root path that was scanned */
	rootPath: string;
	/** Total size in bytes */
	totalBytes: number;
	/** Scan metadata */
	metadata: ScanMetadata;
	/** Whether scan was incomplete */
	incomplete: boolean;
	/** Reason for incompleteness */
	incompleteReason?: ScanIncompleteReason;
	/** Number of unreadable entries omitted (file stat failures and permission-denied directories). */
	skippedCount: number;
}
