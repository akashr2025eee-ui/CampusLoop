export function notFound(req, res) {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.path}` });
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error.name === "MulterError") {
    return res.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({ message: error.code === "LIMIT_FILE_SIZE" ? "File must be 10 MB or smaller" : "The uploaded file is invalid" });
  }
  if (error.name === "ValidationError") {
    return res.status(400).json({ message: error.message });
  }
  if (error.code === 11000) return res.status(409).json({ message: "A record with that value already exists" });
  if (error.name === "CastError") return res.status(400).json({ message: "Invalid record identifier" });
  console.error(error);
  res.status(error.status || 500).json({
    message: error.status ? error.message : "An unexpected server error occurred"
  });
}
