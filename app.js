import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, doc, addDoc, updateDoc, deleteDoc, query, where, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyB6jYkwx1wUVMvFbqM9kHyqKKUuNYa-1XE",
  authDomain: "candle-inventory-system.firebaseapp.com",
  projectId: "candle-inventory-system",
  storageBucket: "candle-inventory-system.firebasestorage.app",
  messagingSenderId: "1019366075001",
  appId: "1:1019366075001:web:de2c956ca8a15e384e02a8",
  measurementId: "G-M0MPH2BS7T"
};
const app = initializeApp(firebaseConfig), auth = getAuth(app), db = getFirestore(app);
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let candles = [], editId = null, signup = false, stop = null;

const messages = {
  "auth/invalid-credential": "Wrong email or password.",
  "auth/email-already-in-use": "This email is already registered. Log in instead.",
  "auth/weak-password": "Use at least 6 characters.",
  "auth/operation-not-allowed": "Email/Password sign-in is not enabled in Firebase.",
  "auth/unauthorized-domain": "Add this domain in Firebase Authentication settings.",
  "permission-denied": "Permission denied. Check that the Firestore rules are published."
};
const explain = e => messages[e.code] || e.message;

$("switch").onclick = () => {
  signup = !signup;
  $("authBtn").textContent = signup ? "Create account" : "Log in";
  $("switch").textContent = signup ? "I already have an account" : "Create a new account";
  $("authText").textContent = signup ? "Create your shop account." : "Log in to manage your shop.";
  $("authErr").textContent = "";
};
$("authForm").onsubmit = async e => {
  e.preventDefault();
  $("authErr").textContent = "";
  try {
    await (signup ? createUserWithEmailAndPassword : signInWithEmailAndPassword)(auth, $("email").value, $("password").value);
    e.target.reset();
  } catch (err) { $("authErr").textContent = explain(err); }
};
$("logout").onclick = () => signOut(auth);

onAuthStateChanged(auth, user => {
  if (stop) stop();
  stop = null;
  candles = [];
  $("auth").hidden = !!user;
  $("app").hidden = !user;
  $("appErr").textContent = "";
  $("modal").close();
  render();
  if (!user) return;
  $("who").textContent = user.email;
  stop = onSnapshot(query(collection(db, "candles"), where("uid", "==", user.uid)), snap => {
    candles = snap.docs.map(d => {
      const x = d.data();
      return { id: d.id, name: String(x.name ?? x.productName ?? "Unnamed"), scent: x.scent ?? "", category: x.category ?? "Sweet",
        quantity: Number(x.quantity ?? x.stock) || 0, min: Number(x.min ?? x.minLevel ?? 5), price: Number(x.price ?? x.unitCost) || 0 };
    }).sort((a, b) => a.name.localeCompare(b.name));
    render();
  }, err => $("appErr").textContent = explain(err));
});

function render() {
  const low = c => c.quantity <= c.min;
  $("sTypes").textContent = candles.length;
  $("sUnits").textContent = candles.reduce((t, c) => t + c.quantity, 0);
  $("sValue").textContent = "$" + candles.reduce((t, c) => t + c.price * c.quantity, 0).toFixed(2);
  $("sLow").textContent = candles.filter(low).length;
  const q = $("search").value.toLowerCase();
  const list = candles.filter(c => (c.name + " " + c.scent + " " + c.category).toLowerCase().includes(q) && ($("filter").value === "all" || low(c)));
  $("grid").innerHTML = list.map(c => {
    const [cls, status] = c.quantity === 0 ? ["out", "Out of stock"] : low(c) ? ["low", "Low stock"] : ["", "In stock"];
    const art = { Sweet: "lily", Floral: "rose", Woody: "butterfly", "Gift set": "logo" }[c.category] || "rose";
    return `<article class="item"><div class="shelf"><img src="images/${art}.jpg" alt=""></div>
      <div class="info"><div class="row"><h3>${esc(c.name)}</h3><span class="price">$${c.price.toFixed(2)}</span></div>
      <p>Scent: ${esc(c.scent || "-")}</p><p>Category: ${esc(c.category)}</p><p>Quantity: ${c.quantity} (min ${c.min})</p>
      <div><span class="tag ${cls}">${status}</span></div>
      <div class="row"><button data-edit="${c.id}">Edit</button><button class="del" data-del="${c.id}">Delete</button></div></div></article>`;
  }).join("") || `<p class="empty">${candles.length ? "No candles match your search" : "Your shelf is waiting for its first little flame"}</p>`;
}
$("search").oninput = $("filter").onchange = render;

function openForm(c) {
  editId = c ? c.id : null;
  $("form").reset();
  $("formErr").textContent = "";
  $("formTitle").textContent = c ? "Edit candle" : "Add candle";
  if (c) for (const el of $("form").elements) if (el.name) el.value = c[el.name];
  $("modal").showModal();
}
$("add").onclick = () => openForm();
$("cancel").onclick = () => $("modal").close();

$("form").onsubmit = async e => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  for (const k of ["price", "quantity", "min"]) data[k] = Number(data[k]);
  data.uid = auth.currentUser.uid;
  data.updatedAt = serverTimestamp();
  // Field names required by the team's Firestore rules
  data.minLevel = data.min;
  delete data.min;
  data.unitCost = data.price;
  $("save").disabled = true;
  try {
    if (editId) await updateDoc(doc(db, "candles", editId), data);
    else await addDoc(collection(db, "candles"), { ...data, createdAt: serverTimestamp() });
    $("modal").close();
  } catch (err) { $("formErr").textContent = explain(err); }
  $("save").disabled = false;
};

$("grid").onclick = async e => {
  const { edit, del } = e.target.dataset;
  if (edit) openForm(candles.find(c => c.id === edit));
  if (del && confirm("Delete this candle?")) {
    try { await deleteDoc(doc(db, "candles", del)); }
    catch (err) { $("appErr").textContent = explain(err); }
  }
};

// Suggested scents: one tap fills the field
$("chips").onclick = e => {
  if (e.target.tagName === "BUTTON") $("form").elements.scent.value = e.target.textContent;
};
