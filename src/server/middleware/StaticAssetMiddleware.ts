import express from 'express';
import path from 'path';

export const StaticAssetMiddleware = express.static(
  path.join(__dirname, '..', '..', '..', 'public')
);
