// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright 2026 Grigory Olshansky

import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import GObject from 'gi://GObject';
import St from 'gi://St';
import {deform} from './animationGeometry.js';
import {contract} from './core/contract.js';

export function roundedPath(cr, x, y, width, height, radius) {
    cr.newSubPath();
    cr.arc(x + width - radius, y + radius, radius, -Math.PI / 2, 0);
    cr.arc(x + width - radius, y + height - radius, radius, 0, Math.PI / 2);
    cr.arc(x + radius, y + height - radius, radius, Math.PI / 2, Math.PI);
    cr.arc(x + radius, y + radius, radius, Math.PI, Math.PI * 1.5);
    cr.closePath();
}

const snippetShader = typeof Clutter.ShaderEffect.new_with_snippet === 'function';
const roundUniforms = `
    uniform float width;
    uniform float height;
    uniform float radius;`;
const roundMask = `
    vec2 size = vec2(width, height);
    vec2 p = cogl_tex_coord_in[0].xy * size - size * 0.5;
    vec2 q = abs(p) - (size * 0.5 - vec2(radius));
    float distance = length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - radius;
    float alpha = 1.0 - smoothstep(-0.75, 0.75, distance);
    cogl_color_out *= alpha;`;

/** Clip a blurred backdrop to the folder outline. */
class RoundedBackdropEffect extends Clutter.ShaderEffect {
    _init() {
        if (snippetShader) {
            super._init();
        } else {
            super._init({shader_type: Clutter.ShaderType?.FRAGMENT_SHADER ?? Cogl.ShaderType.FRAGMENT});
            this.set_shader_source(`
                uniform sampler2D tex;
                ${roundUniforms}
                void main() {
                    cogl_color_out = texture2D(tex, cogl_tex_coord_in[0].xy) * cogl_color_in;
                    ${roundMask}
                }`);
        }
        this._values = new Map();
        this._dimensions = new Map();
    }

    vfunc_paint_target(...args) {
        const actor = this.get_actor();
        if (!actor || !Number.isFinite(actor.width) || !Number.isFinite(actor.height) ||
            actor.width <= 0 || actor.height <= 0)
            return;
        for (const [name, number] of [['width', actor.width], ['height', actor.height],
            ['radius', Math.min(contract.layout.radius, actor.width / 2, actor.height / 2)]]) {
            if (this._dimensions.get(name) === number)
                continue;
            let value = this._values.get(name);
            if (!value) {
                value = new GObject.Value();
                value.init(GObject.TYPE_FLOAT);
                this._values.set(name, value);
            }
            value.set_float(number);
            this.set_uniform_value(name, value);
            this._dimensions.set(name, number);
        }
        super.vfunc_paint_target(...args);
    }
}

// Only register the new virtual method on Clutter versions that provide it.
if (snippetShader) {
    Object.defineProperty(RoundedBackdropEffect.prototype, 'vfunc_get_static_snippet', {
        value() {
            return Cogl.Snippet.new(Cogl.SnippetHook.FRAGMENT, roundUniforms, roundMask);
        },
    });
}
export const RoundedBackdrop = GObject.registerClass(
    {GTypeName: 'DockGroupsRoundedBackdropV1'}, RoundedBackdropEffect);

/** Deform a folder mesh relative to its dock icon. */
export const FlowEffect = GObject.registerClass({GTypeName: 'DockGroupsFlowV2'},
class FlowEffect extends Clutter.DeformEffect {
    _init(side, style = 1) {
        super._init();
        this.side = side;
        this.style = style;
        this.progress = 1;
        this.originX = 0;
        this.originY = 0;
        this.set_n_tiles(24, 24);
    }

    vfunc_deform_vertex(width, height, vertex) {
        if (![width, height, this.originX, this.originY, this.progress].every(Number.isFinite) ||
            width <= 0 || height <= 0)
            return;
        if (vertex.tx === 0 && vertex.ty === 0) {
            const actor = this.get_actor();
            const volume = actor?.get_paint_volume();
            const origin = volume?.get_origin();
            const usable = volume && origin &&
                [origin.x, origin.y, volume.get_width(), volume.get_height()].every(Number.isFinite);
            const offsetX = usable ? Math.ceil(origin.x + volume.get_width() + .75) -
                Math.round(volume.get_width()) - 3 : -2;
            const offsetY = usable ? Math.ceil(origin.y + volume.get_height() + .75) -
                Math.round(volume.get_height()) - 3 : -2;
            const scale = actor?.get_resource_scale() ?? 1;
            this._textureX = (this.originX - offsetX) * scale;
            this._textureY = (this.originY - offsetY) * scale;
        }
        if (![this._textureX, this._textureY, vertex.x, vertex.y].every(Number.isFinite))
            return;
        const p = Math.max(0, Math.min(1, this.progress));
        const edge = this.side === St.Side.TOP ? 1 : this.side === St.Side.LEFT ? 2 : this.side === St.Side.RIGHT ? 3 : 0;
        const mapped = deform({x: vertex.x, y: vertex.y}, {x: 0, y: 0, width, height},
            {x: this._textureX, y: this._textureY}, p, edge, this.style);
        vertex.x = mapped.x;
        vertex.y = mapped.y;
    }
});
