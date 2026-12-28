package de.veit.brouter.web;

import java.io.IOException;

import org.teavm.jso.typedarrays.Int8Array;
import org.teavm.runtime.fs.VirtualFile;
import org.teavm.runtime.fs.VirtualFileAccessor;
import org.teavm.runtime.fs.VirtualFileSystem;

/** Nur lesendes Dateisystem über {@link HostFileOpener}. */
final class HostFileSystem implements VirtualFileSystem {
  private final HostFileOpener opener;

  HostFileSystem(HostFileOpener opener) {
    this.opener = opener;
  }

  @Override
  public String getUserDir() {
    return "/";
  }

  @Override
  public VirtualFile getFile(String path) {
    String relative = path.startsWith("/") ? path.substring(1) : path;
    return new Entry(relative, relative.contains(".") ? opener.open(relative) : null);
  }

  @Override
  public boolean isWindows() {
    return false;
  }

  @Override
  public String canonicalize(String path) {
    return path;
  }

  @Override
  public String[] getRoots() {
    return new String[] {"/"};
  }

  private static final class Entry implements VirtualFile {
    private final String path;
    private final HostFile file;

    Entry(String path, HostFile file) {
      this.path = path;
      this.file = file;
    }

    @Override
    public String getName() {
      return path.substring(path.lastIndexOf('/') + 1);
    }

    @Override
    public boolean isDirectory() {
      return !path.contains(".");
    }

    @Override
    public boolean isFile() {
      return file != null;
    }

    @Override
    public String[] listFiles() {
      return new String[0];
    }

    @Override
    public VirtualFileAccessor createAccessor(boolean readable, boolean writable, boolean append) {
      return file == null || writable ? null : new Reader(file);
    }

    @Override
    public boolean createFile(String name) {
      return false;
    }

    @Override
    public boolean createDirectory(String name) {
      return false;
    }

    @Override
    public boolean delete() {
      return false;
    }

    @Override
    public boolean adopt(VirtualFile other, String name) {
      return false;
    }

    @Override
    public boolean canRead() {
      return isDirectory() || file != null;
    }

    @Override
    public boolean canWrite() {
      return false;
    }

    @Override
    public long lastModified() {
      return 0;
    }

    @Override
    public boolean setLastModified(long time) {
      return false;
    }

    @Override
    public boolean setReadOnly(boolean readOnly) {
      return false;
    }

    @Override
    public int length() {
      return file == null ? 0 : file.getSize();
    }
  }

  private static final class Reader implements VirtualFileAccessor {
    private final HostFile file;
    private int position;

    Reader(HostFile file) {
      this.file = file;
    }

    @Override
    public int read(byte[] buffer, int offset, int limit) {
      int wanted = Math.min(limit, file.getSize() - position);
      if (wanted <= 0) return -1;
      Int8Array part = new Int8Array(wanted);
      int count = file.read(part, position);
      if (count <= 0) return -1;
      byte[] bytes = part.copyToJavaArray();
      System.arraycopy(bytes, 0, buffer, offset, count);
      position += count;
      return count;
    }

    @Override
    public void write(byte[] buffer, int offset, int limit) throws IOException {
      throw new IOException("read only");
    }

    @Override
    public int tell() {
      return position;
    }

    @Override
    public void seek(int target) {
      position = target;
    }

    @Override
    public void skip(int amount) {
      position += amount;
    }

    @Override
    public int size() {
      return file.getSize();
    }

    @Override
    public void resize(int size) throws IOException {
      throw new IOException("read only");
    }

    @Override
    public void close() {
    }

    @Override
    public void flush() {
    }
  }
}
