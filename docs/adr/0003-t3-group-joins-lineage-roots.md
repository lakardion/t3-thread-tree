# A T3 group joins Lineage roots

A thread that the user starts by hand inside a T3 group has no spawner, so it was a loose root next to the group of its siblings. ADR 0002 allows the spawner chain only, to avoid grouping by message text. A T3 group is a record of T3 (`group.id` on the thread), not message text, so it is not the key edge that ADR 0002 rejected. Each Lineage root that shares a T3 group with an older root now joins the oldest root of the group's members.

## Consequences

- The spawner chain stays first. A thread with a spawner never gets a T3 group edge, so no Lineage group splits.
- A joined root takes its own members with it, so two Lineage groups of one T3 group become one.
- A keyed joined thread has the joined root as its map thread.
- The details of a joined thread do not say "Launched by".
- A root outside the T3 group gets no edge: the user took it out.
