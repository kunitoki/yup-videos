// Copyright (c) 2026 - kunitoki@gmail.com
ObjC.import('CoreGraphics');
ObjC.bindFunction('CGPreflightScreenCaptureAccess', ['bool', []]);
function run([pid, title]) {
    if (!$.CGPreflightScreenCaptureAccess())
        throw Error('Enable Screen & System Audio Recording for the invoking terminal and relaunch it.');
    if (!pid) return 'ready';
    const windows = ObjC.deepUnwrap($.CGWindowListCopyWindowInfo(1, 0));
    const match = windows.find(w => w.kCGWindowOwnerPID === Number(pid)
        && w.kCGWindowName?.includes(title) && w.kCGWindowBounds.Width >= 300);
    return match ? String(match.kCGWindowNumber) : '';
}
