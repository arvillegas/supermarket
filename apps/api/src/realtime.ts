import type { Server } from 'socket.io';

let ioInstance: Server | null = null;

export function setSocketServer(io: Server) {
  ioInstance = io;
}

export function emitRealtime(event: string, payload: unknown) {
  if (ioInstance) {
    ioInstance.emit(event, payload);
  }
}
