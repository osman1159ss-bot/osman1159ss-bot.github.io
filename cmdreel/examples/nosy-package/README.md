# A package that does more than it says

`npm install ./pkg` installs a harmless package whose install script does what real
malicious packages have done, against a **fake** home folder: it opens an SSH key, adds a
line to `.bashrc`, and contacts a server that has nothing to do with the install. It reads
the key but sends nothing: the request is a plain `GET` of a public page.

```sh
./run.sh     # needs npm and cmdreel
```
