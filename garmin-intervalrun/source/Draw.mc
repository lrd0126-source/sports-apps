import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

// Shared AMOLED visual system: high contrast, restrained accents.
module Draw {
    const WHITE = 0xF4F7FB;
    const MUTED = 0x9DAAB9;
    const EDGE = 0x293441;
    const PANEL = 0x141D26;
    const ACCENT = 0xBDF64D;
    const CYAN = 0x58CFFF;
    const AMBER = 0xFFCA65;
    const RED = 0xFF676E;

    function clear(dc) {
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
    }
    function card(dc, x, y, w, h, color) {
        dc.setColor(color, Graphics.COLOR_BLACK);
        dc.fillRoundedRectangle(x, y, w, h, dc.getWidth()*0.045);
    }
    function absVal(v) { return v<0?-v:v; }

    // Safe text width based on the full bounding box and horizontal offset.
    function safeWidth(dc, x, y, fh) {
        var cx=dc.getWidth()/2.0; var cy=dc.getHeight()/2.0;
        var r=(dc.getWidth()<dc.getHeight()?dc.getWidth():dc.getHeight())/2.0-12;
        var d=absVal(y-cy)+fh/2.0;
        if (d>=r) { return 0; }
        var a=Math.sqrt(r*r-d*d)-absVal(x-cx);
        return a>0?2*a:0;
    }
    function crop(dc,font,str,width) {
        if (dc.getTextWidthInPixels(str,font)<=width) { return str; }
        var n=str.length();
        while (n>0) {
            n--;
            if (n==0) { break; }
            var shortStr=str.substring(0,n)+"...";
            if (dc.getTextWidthInPixels(shortStr,font)<=width) { return shortStr; }
        }
        return "";
    }
    // Vertically centered text: choose a font according to measured width
    // and height. Never draw long captions outside the round screen.
    function mid(dc,x,y,maxW,maxH,fonts,str,color) {
        if (str==null || str.length()==0) { return; }
        var f=fonts[fonts.size()-1];
        var limit=0;
        for (var i=0;i<fonts.size();i++) {
            f=fonts[i];
            var fh=dc.getFontHeight(f);
            var sw=safeWidth(dc,x,y,fh);
            limit=sw<maxW?sw:maxW;
            if (fh<=maxH && dc.getTextWidthInPixels(str,f)<=limit) {
                dc.setColor(color,Graphics.COLOR_TRANSPARENT);
                dc.drawText(x,y-fh/2.0,f,str,Graphics.TEXT_JUSTIFY_CENTER);
                return;
            }
        }
        var clipped=crop(dc,f,str,limit);
        if (clipped.length()>0) {
            dc.setColor(color,Graphics.COLOR_TRANSPARENT);
            dc.drawText(x,y-dc.getFontHeight(f)/2.0,f,clipped,Graphics.TEXT_JUSTIFY_CENTER);
        }
    }
    function caption(dc,x,y,width,str,color) {
        mid(dc,x,y,width,dc.getHeight()*0.11,[Graphics.FONT_TINY,Graphics.FONT_XTINY],str,color);
    }
    function rule(dc,y,left,right) {
        dc.setColor(EDGE,Graphics.COLOR_TRANSPARENT);
        dc.setPenWidth(1);
        dc.drawLine(left,y,right,y);
    }
    function arrow(dc,x,y,size,down,color) {
        var d=down?1:-1;
        dc.setPenWidth(2);
        dc.setColor(color,Graphics.COLOR_TRANSPARENT);
        dc.drawLine(x-size,y-d*size/2,x,y+d*size/2);
        dc.drawLine(x,y+d*size/2,x+size,y-d*size/2);
        dc.setPenWidth(1);
    }
    function progressRing(dc,progress,color,target) {
        var w=dc.getWidth(); var h=dc.getHeight();
        var r=(w<h?w:h)*0.475;
        var cx=w/2; var cy=h/2;
        dc.setPenWidth((w*0.018).toNumber());
        dc.setColor(EDGE,Graphics.COLOR_TRANSPARENT);
        dc.drawCircle(cx,cy,r);
        dc.setColor(color,Graphics.COLOR_TRANSPARENT);
        if (progress>=0.995) { dc.drawCircle(cx,cy,r); }
        else if (progress>0.005) {
            var end=90-(360*progress).toNumber();
            if (end<0) { end+=360; }
            dc.drawArc(cx,cy,r,Graphics.ARC_CLOCKWISE,90,end);
        }
        dc.setPenWidth(1);
        if (target!=null && target>=0 && target<0.995) {
            var rad=Math.toRadians(90-360*target);
            var mx=cx+r*Math.cos(rad); var my=cy-r*Math.sin(rad);
            dc.setColor(WHITE,Graphics.COLOR_BLACK); dc.fillCircle(mx,my,w*0.016);
            dc.setColor(Graphics.COLOR_BLACK,Graphics.COLOR_BLACK); dc.fillCircle(mx,my,w*0.005);
        }
    }
}
