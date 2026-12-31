
const User = require('../models/User');
const jwt = require('jsonwebtoken');
const firebaseAdmin = require('../config/firebase');

// ==========================================
// TOKEN GENERATORS
// ==========================================
function generateAccessToken(user) {
  return jwt.sign(
    {
      id: user._id,
      username: user.username,
      role: user.role
    },
    process.env.JWT_SECRET,
    {
      expiresIn: process.env.TOKEN_EXPIRE || '15m'
    }
  );
}

function generateRefreshToken(user) {
  return jwt.sign(
    {
      id: user._id,
      role: user.role
    },
    process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET,
    {
      expiresIn: process.env.REFRESH_EXPIRE || '7d'
    }
  );
}

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'Lax',
  path: '/',
  maxAge: 7 * 24 * 60 * 60 * 1000
};

// ==========================================
// REGISTER
// ==========================================
exports.register = async (req, res) => {
  try {
    const {
      nama,
      username,
      email,
      password,
      nohp,
      alamat
    } = req.body;

    if (!nama || !username || !email || !password) {
      return res.status(400).json({
        error: 'Nama, username, email, dan password wajib diisi.'
      });
    }

    const user = new User({
      nama,
      username,
      email,
      password,
      nohp: nohp || '',
      alamat: alamat || ''
    });

    await user.save();

    res.status(201).json({
      message: 'Akun berhasil dibuat.'
    });

  } catch (err) {
    console.error('Register error:', err);

    res.status(500).json({
      error: 'Terjadi kesalahan saat mendaftar: ' + err.message
    });
  }
};

// ==========================================
// LOGIN
// ==========================================
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });

    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({
        error: 'Email atau password salah.'
      });
    }

    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);

    // Cookie dibedakan berdasarkan role
    if (user.role === 'admin') {
      res.cookie('adminRefreshToken', refreshToken, cookieOptions);
    } else {
      res.cookie('userRefreshToken', refreshToken, cookieOptions);
    }

    res.json({
      accessToken,
      role: user.role
    });

  } catch (err) {
    console.error('Login error:', err);

    res.status(500).json({
      error: 'Login gagal: ' + err.message
    });
  }
};

// ==========================================
// REFRESH TOKEN
// ==========================================
exports.refreshToken = async (req, res) => {
  try {
    const role = req.body?.role;

if (!['admin', 'user'].includes(role)) {
  return res.status(400).json({
    error: 'Role tidak valid.'
  });
}

    const token = role === 'admin'
      ? req.cookies.adminRefreshToken
      : req.cookies.userRefreshToken;

    if (!token) {
      return res.status(401).json({
        error: 'Refresh token tidak ditemukan.'
      });
    }

    jwt.verify(
      token,
      process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET,
      async (err, decoded) => {
        if (err) {
          return res.status(403).json({
            error: 'Refresh token tidak valid atau kedaluwarsa.'
          });
        }

        try {
          const user = await User.findById(decoded.id);

          if (!user || user.role !== role) {
            return res.status(401).json({
              error: 'Sesi tidak valid.'
            });
          }

          const newAccessToken = generateAccessToken(user);

          res.json({
            accessToken: newAccessToken,
            role: user.role
          });

        } catch (error) {
          console.error('Refresh token error:', error);

          res.status(500).json({
            error: 'Gagal memperbarui token.'
          });
        }
      }
    );

  } catch (err) {
    console.error('Refresh error:', err);

    res.status(500).json({
      error: 'Gagal memperbarui token.'
    });
  }
};

// ==========================================
// LOGOUT
// ==========================================
exports.logout = (req, res) => {
  const role = req.body?.role === 'admin' ? 'admin' : 'user';

  const clearOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'Lax',
    path: '/'
  };

  if (role === 'admin') {
    res.clearCookie('adminRefreshToken', clearOptions);
  } else {
    res.clearCookie('userRefreshToken', clearOptions);
  }

  res.json({
    message: 'Logout berhasil.'
  });
};

// ==========================================
// GET USER PROFILE
// ==========================================
exports.profile = async (req, res) => {
  try {
    const user = await User.findById(req.user.id)
      .select('-password');

    if (!user) {
      return res.status(404).json({
        error: 'User tidak ditemukan.'
      });
    }

    res.json({ user });

  } catch (err) {
    console.error('Profile error:', err);

    res.status(500).json({
      error: 'Gagal mengambil profil.'
    });
  }
};

// ==========================================
// UPDATE USER PROFILE
// ==========================================
exports.updateProfile = async (req, res) => {
  try {
    const {
      nama,
      username,
      email,
      nohp,
      alamat
    } = req.body;

    const updated = await User.findByIdAndUpdate(
      req.user.id,
      {
        nama,
        username,
        email,
        nohp,
        alamat
      },
      {
        new: true,
        runValidators: true
      }
    ).select('-password');

    if (!updated) {
      return res.status(404).json({
        error: 'User tidak ditemukan.'
      });
    }

    res.json({
      message: 'Profil berhasil diperbarui.',
      user: updated
    });

  } catch (err) {
    console.error('Update profile error:', err);

    res.status(500).json({
      error: 'Gagal memperbarui profil.'
    });
  }
};

// ==========================================
// LOGIN USER
// ==========================================
exports.loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({
      email,
      role: 'user'
    });

    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({
        error: 'Email atau password salah.'
      });
    }

    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);

    res.cookie('userRefreshToken', refreshToken, cookieOptions);

    res.json({
      accessToken,
      role: user.role
    });

  } catch (err) {
    console.error('Login user error:', err);

    res.status(500).json({
      error: 'Login gagal: ' + err.message
    });
  }
};

// ==========================================
// LOGIN ADMIN
// ==========================================
exports.loginAdmin = async (req, res) => {
  try {
    const { email, password } = req.body;

    const admin = await User.findOne({
      email,
      role: 'admin'
    });

    if (!admin || !(await admin.comparePassword(password))) {
      return res.status(401).json({
        error: 'Email atau password salah.'
      });
    }

    const accessToken = generateAccessToken(admin);
    const refreshToken = generateRefreshToken(admin);

    res.cookie('adminRefreshToken', refreshToken, cookieOptions);

    res.json({
      accessToken,
      role: admin.role
    });

  } catch (err) {
    console.error('Login admin error:', err);

    res.status(500).json({
      error: 'Login gagal: ' + err.message
    });
  }
};

// ==========================================
// GOOGLE LOGIN (USER ONLY)
// ==========================================
exports.googleLogin = async (req, res) => {
  try {
    const { idToken } = req.body;

    if (!idToken) {
      return res.status(400).json({
        error: 'Token Google tidak ditemukan.'
      });
    }

    // Verifikasi token dari Firebase
    const decodedToken = await firebaseAdmin.verifyIdToken(idToken);

    const email = decodedToken.email?.toLowerCase();
    const googleId = decodedToken.uid;

    if (!email || !decodedToken.email_verified) {
      return res.status(401).json({
        error: 'Email Google belum terverifikasi.'
      });
    }

    // Cari akun berdasarkan Google ID atau email
    let user = await User.findOne({
      $or: [
        { googleId },
        { email }
      ]
    });

    // Tolak jika email tersebut milik admin
    if (user && user.role !== 'user') {
      return res.status(403).json({
        error: 'Login Google hanya tersedia untuk pengguna.'
      });
    }

    if (!user) {
      const baseUsername = email.split('@')[0]
        .replace(/[^a-zA-Z0-9_]/g, '')
        .slice(0, 20) || 'pengguna';

      let username = baseUsername;
      let counter = 1;

      while (await User.exists({ username })) {
        username = `${baseUsername}${counter++}`;
      }

      user = new User({
        nama: decodedToken.name || baseUsername,
        username,
        email,
        googleId,
        authProvider: 'google',
        role: 'user'
      });

      await user.save();
    } else {
      if (user.googleId && user.googleId !== googleId) {
        return res.status(403).json({
          error: 'Akun Google tidak cocok.'
        });
      }

      user.googleId = googleId;
      user.authProvider = 'google';
      await user.save();
    }

    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);

    res.cookie('userRefreshToken', refreshToken, cookieOptions);

    return res.json({
      message: 'Login Google berhasil.',
      accessToken,
      role: 'user'
    });

  } catch (err) {
    console.error('Google login error:', err);

    return res.status(401).json({
      error: 'Login Google gagal.'
    });
  }
};