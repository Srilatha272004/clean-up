import { Capacitor } from '@capacitor/core';
import { Media } from '@capacitor-community/media';

/**
 * file-system.js
 * Handles interactions with the File System Access API and Native Gallery.
 */

// Check if a file is an image based on MIME type.
function isImage(file) {
    // Basic check for file objects (Web)
    if (file.type && file.type.startsWith('image/')) return true;
    // For Native Media objects, we assume they are images if fetched via Media plugin
    return true;
}

/**
 * Prompt user to select a directory or scan gallery.
 * @returns {Promise<{handle: any, file: File|any, id: string, nativePath?: string}[]>}
 */
export async function selectDirectory() {
    // 1. Native Mobile App (Android/iOS)
    if (Capacitor.isNativePlatform()) {
        try {
            // Explicitly trigger permission prompt by requesting albums first
            await Media.getAlbums();

            // Fetch photos from Gallery
            const result = await Media.getMedias({
                quantity: 100, // Fetch last 100 photos
                types: 'photos',
                sort: 'date_desc' // Newest first
            });

            // Transform to our app's internal format
            return result.medias.map(media => ({
                handle: null, // No handle needed for native
                file: {
                    name: 'Photo', // Native doesn't always give name
                    size: 0, // Not strictly needed for UI
                    type: 'image/jpeg'
                    // We need a way to display it. 
                    // On Native, 'path' or 'webPath' is used.
                },
                id: media.identifier, // Important for deletion
                nativePath: media.path,
                webPath: media.webPath // Viewable in <img> tag
            }));

        } catch (err) {
            console.error("Native Gallery Error:", err);
            alert("Could not access Gallery. Reason: " + (err.message || JSON.stringify(err)));
            return [];
        }
    }

    // 2. Desktop Web (Folder Picker)
    // 2. Desktop Web (Folder Picker)
    if (window.showDirectoryPicker) {
        try {
            const dirHandle = await window.showDirectoryPicker();
            const results = [];
            for await (const entry of dirHandle.values()) {
                if (entry.kind === 'file') {
                    const file = await entry.getFile();
                    if (isImage(file)) {
                        results.push({
                            handle: entry,
                            file: file,
                            id: Math.random().toString(36).substr(2, 9)
                        });
                    }
                }
            }
            return results;
        } catch (err) {
            if (err.name === 'AbortError') return [];
            console.warn('Directory Picker failed, falling back:', err);
        }
    }

    // 3. Web Fallback (File Input)
    return new Promise((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.multiple = true;
        input.webkitdirectory = true;
        input.accept = 'image/*';

        input.onchange = async (e) => {
            const files = Array.from(e.target.files);
            const results = files.filter(isImage).map(file => ({
                handle: null,
                file: file,
                id: Math.random().toString(36).substr(2, 9)
            }));
            resolve(results);
        };

        input.oncancel = () => resolve([]);
        input.click();
    });
}

export async function deleteFiles(itemsToDelete) {
    let successCount = 0;
    let failCount = 0;

    // 1. Native Mobile App
    if (Capacitor.isNativePlatform()) {
        const identifiers = itemsToDelete.map(item => item.id);
        if (identifiers.length === 0) return { successCount: 0, failCount: 0 };

        try {
            await Media.deleteMedias({
                identifiers: identifiers
            });
            successCount = identifiers.length;
        } catch (err) {
            console.error("Native Delete Failed:", err);
            failCount = identifiers.length;
            alert("Failed to delete photos. Did you grant permission?");
        }
        return { successCount, failCount };
    }

    // 2. Web (Desktop/Mobile Web)
    for (const item of itemsToDelete) {
        if (!item.handle) {
            failCount++;
            continue;
        }
        try {
            await item.handle.remove();
            successCount++;
        } catch (err) {
            console.error('Failed to delete:', item.file.name, err);
            failCount++;
        }
    }

    // Warn user if Web Delete Failed
    if (failCount > 0) {
        if (!window.showDirectoryPicker) {
            // Mobile Web
            alert("Mobile Web Limitation: Cannot delete files directly. Please install the App (APK) for full features.");
        } else if (successCount === 0) {
            // Desktop Blocked
            alert("Deletion Failed: Browser blocked access. Ensure you grant 'Edit' permission when selecting the folder.");
        }
    }

    return { successCount, failCount };
}

