# Copilot screenshots

The brief requires each member to commit a screenshot of their own GitHub
Copilot session working on `src/middleware/auth.js`, and to mark that commit
as Copilot-assisted.

Name your file after yourself, for example `copilot-george.png`.

What the screenshot should show:

- VS Code with `src/middleware/auth.js` open.
- A Copilot inline suggestion (the grey text), or Copilot Chat explaining the
  file line by line.

How to produce one:

1. Install the **GitHub Copilot** and **GitHub Copilot Chat** extensions in
   VS Code. They are free for students through
   <https://education.github.com/>.
2. Open `src/middleware/auth.js`.
3. Write a comment and a function signature yourself, for example
   `// reject the request unless the user holds one of these roles` followed
   by `const authorize =`, and let Copilot suggest the body. Read the
   suggestion before accepting it.
4. Ask Copilot Chat: *"Explain authenticate in this file line by line."*
5. Screenshot it, save it here, and commit with a message ending in
   `(Copilot-assisted)`.

Any member may be asked in the demo to explain any line of this file, so read
the explanation Copilot gives you rather than only capturing it.
