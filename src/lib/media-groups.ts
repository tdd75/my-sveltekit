import * as m from '#lib/paraglide/messages.js';

/** Photo albums and video collections: playlists of their own kind, with their own pages. */
export type GroupKind = 'album' | 'collection';

export interface GroupConfig {
	media: 'image' | 'video';
	/** The page listing every photo or video. */
	allHref: string;
	/** The page listing the groups; each group lives under it at `/<id>`. */
	listHref: string;
	section: () => string;
	all: () => string;
	groups: () => string;
	newGroup: () => string;
	noGroups: () => string;
	empty: () => string;
	add: () => string;
	addTo: () => string;
	removeFrom: () => string;
	deleteGroup: () => string;
	deleteConfirm: (name: string) => string;
	count: (count: number) => string;
}

export const GROUPS: Record<GroupKind, GroupConfig> = {
	album: {
		media: 'image',
		allHref: '/user/photos',
		listHref: '/user/photos/albums',
		section: () => m['media.photos']({}),
		all: () => m['media.all_documents']({}),
		groups: () => m['media.albums']({}),
		newGroup: () => m['media.new_album']({}),
		noGroups: () => m['media.no_albums']({}),
		empty: () => m['media.empty_album']({}),
		add: () => m['media.add_photos']({}),
		addTo: () => m['media.add_to_album']({}),
		removeFrom: () => m['media.remove_from_album']({}),
		deleteGroup: () => m['media.delete_album']({}),
		deleteConfirm: (name) => m['media.delete_album_confirm']({ name }),
		count: (count) => (count === 1 ? m['media.photo_one']({}) : m['media.photo_count']({ count }))
	},
	collection: {
		media: 'video',
		allHref: '/user/videos',
		listHref: '/user/videos/collections',
		section: () => m['media.videos']({}),
		all: () => m['media.all_documents']({}),
		groups: () => m['media.collections']({}),
		newGroup: () => m['media.new_collection']({}),
		noGroups: () => m['media.no_collections']({}),
		empty: () => m['media.empty_collection']({}),
		add: () => m['media.add_videos']({}),
		addTo: () => m['media.add_to_collection']({}),
		removeFrom: () => m['media.remove_from_collection']({}),
		deleteGroup: () => m['media.delete_collection']({}),
		deleteConfirm: (name) => m['media.delete_collection_confirm']({ name }),
		count: (count) => (count === 1 ? m['media.video_one']({}) : m['media.video_count']({ count }))
	}
};
