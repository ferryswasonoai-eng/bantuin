/* Klien ringan Supabase (REST + Auth) untuk admin Bantuin. Kunci publishable aman di sisi klien:
   akses data dibatasi RLS, hanya akun yang terdaftar di tabel bantuin_admins. */
(function () {
  "use strict";
  var URL_BASE = "https://uxhzopjmziywllgrorwq.supabase.co";
  var KEY = "sb_publishable_rGpojqc-8kF8KsALRa_CKA_ce8mT-uC";
  var SK = "bantuin_sb";

  function load() { try { return JSON.parse(sessionStorage.getItem(SK) || "null"); } catch (e) { return null; } }
  function store(s) { try { if (s) sessionStorage.setItem(SK, JSON.stringify(s)); else sessionStorage.removeItem(SK); } catch (e) {} }

  function fromTokenResponse(j) {
    return { access_token: j.access_token, refresh_token: j.refresh_token,
             expires_at: Date.now() + (j.expires_in || 3600) * 1000 - 30000,
             email: (j.user && j.user.email) || (load() && load().email) || "" };
  }

  function authCall(grant, body) {
    return fetch(URL_BASE + "/auth/v1/token?grant_type=" + grant, {
      method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify(body)
    }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); });
  }

  function token() {
    var s = load();
    if (!s) return Promise.reject(new Error("Belum login"));
    if (Date.now() < s.expires_at) return Promise.resolve(s.access_token);
    return authCall("refresh_token", { refresh_token: s.refresh_token }).then(function (x) {
      if (!x.ok) { store(null); throw new Error("Sesi berakhir, silakan login lagi"); }
      var ns = fromTokenResponse(x.j); ns.email = s.email; store(ns); return ns.access_token;
    });
  }

  function rest(path, opt) {
    opt = opt || {};
    return token().then(function (t) {
      var h = { apikey: KEY, Authorization: "Bearer " + t, "Content-Type": "application/json" };
      if (opt.prefer) h.Prefer = opt.prefer;
      return fetch(URL_BASE + "/rest/v1/" + path, { method: opt.method || "GET", headers: h, body: opt.body ? JSON.stringify(opt.body) : undefined });
    }).then(function (r) {
      return r.text().then(function (txt) {
        var j = null; try { j = txt ? JSON.parse(txt) : null; } catch (e) {}
        if (!r.ok) { var err = new Error((j && (j.message || j.msg)) || ("Error " + r.status)); err.code = j && j.code; err.status = r.status; throw err; }
        return j;
      });
    });
  }

  var api = {
    session: load,
    login: function (email, password) {
      return authCall("password", { email: email, password: password }).then(function (x) {
        if (!x.ok) throw new Error("Email atau password salah.");
        store(fromTokenResponse(x.j));
        return api.isAdmin().then(function (ok) {
          if (!ok) { store(null); throw new Error("Akun ini belum terdaftar sebagai admin Bantuin."); }
          return load();
        });
      });
    },
    logout: function () { store(null); },
    isAdmin: function () {
      var s = load(); if (!s) return Promise.resolve(false);
      return rest("bantuin_admins?select=user_id").then(function (rows) { return rows.length > 0; }).catch(function () { return false; });
    },
    latestNo: function (prefix) {
      return rest("bantuin_orders?select=invoice_no&invoice_no=like." + encodeURIComponent(prefix + "*") + "&order=invoice_no.desc&limit=1")
        .then(function (r) { return r.length ? r[0].invoice_no : null; });
    },
    list: function (q) {
      var f = "";
      if (q) { var e = encodeURIComponent("*" + q.replace(/[,()*]/g, " ") + "*"); f = "&or=(customer_name.ilike." + e + ",phone.ilike." + e + ",invoice_no.ilike." + e + ")"; }
      return rest("bantuin_orders?select=id,invoice_no,order_date,customer_name,phone,total,status&order=created_at.desc&limit=50" + f);
    },
    get: function (id) { return rest("bantuin_orders?select=*,bantuin_order_items(*)&id=eq." + id).then(function (r) { return r[0]; }); },
    save: function (o) {
      var head = { invoice_no: o.invoice_no, customer_name: o.customer_name, phone: o.phone, address: o.address,
                   notes: o.notes, order_date: o.order_date, status: o.status };
      function items(oid) {
        return o.items.map(function (i) { return { order_id: oid, item_name: i.name, qty: i.qty, unit_price: i.price }; });
      }
      if (o.id) {
        return rest("bantuin_orders?id=eq." + o.id, { method: "PATCH", body: head })
          .then(function () { return rest("bantuin_order_items?order_id=eq." + o.id, { method: "DELETE" }); })
          .then(function () { return rest("bantuin_order_items", { method: "POST", body: items(o.id) }); })
          .then(function () { return api.get(o.id); });
      }
      return rest("bantuin_orders", { method: "POST", prefer: "return=representation", body: head }).then(function (r) {
        var id = r[0].id;
        return rest("bantuin_order_items", { method: "POST", body: items(id) })
          .catch(function (e) { return rest("bantuin_orders?id=eq." + id, { method: "DELETE" }).then(function () { throw e; }); })
          .then(function () { return api.get(id); });
      });
    },
    setStatus: function (id, st) { return rest("bantuin_orders?id=eq." + id, { method: "PATCH", body: { status: st } }); },
    remove: function (id) { return rest("bantuin_orders?id=eq." + id, { method: "DELETE" }); }
  };
  window.BantuinAPI = api;
})();
