// One broken number (NaN) in one pixel becomes a big black box once the glow spreads it. This replaces any broken pixel with its good neighbours, before the glow.
// The test looks at the bits themselves: graphics chips are allowed to optimise isnan() away.
export const GUARD = { uniforms: { tDiffuse: { value: null }, R: { value: null }, bad: { value: 0 } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `varying vec2 v;uniform sampler2D tDiffuse;uniform vec2 R;uniform float bad;
bool ok(vec4 c){uvec4 b=floatBitsToUint(c)&0x7f800000u;return b.x!=0x7f800000u&&b.y!=0x7f800000u&&b.z!=0x7f800000u&&b.w!=0x7f800000u;}
void main(){vec4 c=texture2D(tDiffuse,v);if(!ok(c)){vec4 s=vec4(0.);float n=0.;for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){vec4 q=texture2D(tDiffuse,v+vec2(float(x),float(y))/R);if(ok(q)){s+=q;n+=1.;}}c=n>0.?s/n:vec4(0.,0.,0.,1.);}gl_FragColor=clamp(c,0.,200.);}` };
