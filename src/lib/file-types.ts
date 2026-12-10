export type ExtensionGroup = 'documents' | 'photos' | 'music' | 'videos' | 'other';

export const EXTENSION_GROUPS: ExtensionGroup[] = [
	'documents',
	'photos',
	'music',
	'videos',
	'other'
];

const GROUPS: Record<Exclude<ExtensionGroup, 'other'>, string[]> = {
	documents:
		'pdf epub mobi azw3 fb2 djvu doc docx odt rtf txt md xls xlsx ods csv ppt pptx odp pages numbers key'.split(
			' '
		),
	photos: 'jpg jpeg png gif webp avif heic heif bmp tif tiff svg ico raw dng cr2 nef arw'.split(
		' '
	),
	music: 'mp3 m4a aac flac wav ogg oga opus wma aiff alac mid midi'.split(' '),
	videos: 'mp4 m4v mov mkv webm avi wmv flv mpg mpeg 3gp ts m2ts'.split(' ')
};

/** Which kind of file an extension such as `pdf` (no dot) belongs to. */
export function extensionGroup(extension: string): ExtensionGroup {
	const ext = extension.toLowerCase();
	for (const [group, list] of Object.entries(GROUPS)) {
		if (list.includes(ext)) return group as ExtensionGroup;
	}
	return 'other';
}

/** The extensions sorted into their kinds, leaving out kinds with none. */
export function groupExtensions(extensions: string[]): [ExtensionGroup, string[]][] {
	return EXTENSION_GROUPS.map(
		(group) =>
			[group, extensions.filter((ext) => extensionGroup(ext) === group)] as [
				ExtensionGroup,
				string[]
			]
	).filter(([, list]) => list.length > 0);
}
