import crypto from 'crypto';
import express from 'express';

export class ExpressCSPHashManager {
  static middleware(): express.RequestHandler {
    return (req, res, next) => {
      const originalRender = res.render;
      res.render = function (view, options, callback) {
        const self = this;
        originalRender.call(self, view, options, function (err, html) {
          if (err) {
            if (callback) return callback(err);
            else return next(err);
          }
          const scriptBlocks: string[] = [];
          const regex = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
          let match;
          while ((match = regex.exec(html)) !== null) {
            if (match[1].trim()) scriptBlocks.push(match[1]);
          }
          const hashes = scriptBlocks.map(code =>
            `'sha256-${crypto.createHash('sha256').update(code, 'utf8').digest('base64')}'`
          );
          const baseCSP = "default-src 'self'; script-src 'self'";
          const cspHeader = hashes.length
            ? baseCSP + " " + hashes.join(" ")
            : baseCSP;
          res.setHeader('Content-Security-Policy', cspHeader);
          res.send(html);
          if (callback) callback(null, html);
        });
      };
      next();
    };
  }
}
