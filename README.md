# Cleanup App (Web Version)

A privacy-focused, offline-capable web application to clean up your photo gallery.

## Resource Usage Estimates
This app is extremely lightweight because it uses native web technologies (Vanilla JS/CSS).

-   **Disk Space**: < 5 MB (Application code only)
-   **Memory (RAM)**:
    -   **Base**: ~50 MB (Browser overhead)
    -   **Active**: depends on the number of photos loaded. We use virtualization to keep this low, but loading hundreds of high-res photos to view will naturally use browser memory (typically 100MB - 500MB during active swiping).
-   **CPU**: Very low. Only spikes during the initial folder scan or when decoding a new image.

## How to Run
1.  Open `index.html` in a modern browser (Chrome, Edge, Opera).
    -   *Note: Firefox standard configurations may block File System Access API. Chrome/Edge are recommended.*
2.  Click "Start Cleaning".
3.  Grant permission to view a folder.
