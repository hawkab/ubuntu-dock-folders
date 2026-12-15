// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright 2026 Grigory Olshansky

import Clutter from 'gi://Clutter';
import St from 'gi://St';
import {PopupAnimation} from 'resource:///org/gnome/shell/ui/boxpointer.js';

// Select the box layout API supported by the running GNOME Shell.
export function setBoxOrientation(box, orientation) {
    if ('orientation' in box)
        box.orientation = orientation;
    else
        box.vertical = orientation === Clutter.Orientation.VERTICAL;
}

export function createBoxLayout(orientation, properties = {}) {
    const box = new St.BoxLayout(properties);
    setBoxOrientation(box, orientation);
    return box;
}

// Shell 51 takes an options object. Passing NONE as a number starts a
// transition that our folder animation cancels while input is still muted.
export function popupOptions(menu, animation) {
    if (typeof menu._getPopupAnimationFromParams !== 'function')
        return animation;
    return {animate: animation !== PopupAnimation.NONE, fadeOnly: animation === PopupAnimation.FADE};
}
