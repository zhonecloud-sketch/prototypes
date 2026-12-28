// Orthographic projection for the silhouette test. Inputs are in pixel-centre
// coordinates. The raster is independent of the modeller and its tessellator.
#include <algorithm>
#include <cmath>
#include <cstdint>
struct Vertex { float x, y, z; };
extern "C" void raster(const Vertex* triangles, int count, float* out, int size) {
    for (int i = 0; i < count; ++i) {
        const auto& a = triangles[3*i];
        const auto& b = triangles[3*i+1];
        const auto& c = triangles[3*i+2];
        const double ux = b.x-a.x, uy = b.y-a.y, vx = c.x-a.x, vy = c.y-a.y;
        const double det = ux*vy-uy*vx;
        if (std::abs(det) < 1e-8) continue;
        const int left   = std::max(0, int(std::ceil(std::min({a.x,b.x,c.x}))));
        const int right  = std::min(size-1, int(std::floor(std::max({a.x,b.x,c.x}))));
        const int top    = std::max(0, int(std::ceil(std::min({a.y,b.y,c.y}))));
        const int bottom = std::min(size-1, int(std::floor(std::max({a.y,b.y,c.y}))));
        for (int y=top; y<=bottom; ++y) {
            for (int x=left; x<=right; ++x) {
                const double s = ((x-a.x)*vy - (y-a.y)*vx)/det;
                const double t = ((y-a.y)*ux - (x-a.x)*uy)/det;
                if (s < -1e-6 || t < -1e-6 || s+t > 1.000001) continue;
                float z = a.z+(b.z-a.z)*s+(c.z-a.z)*t;
                out[y*size+x] = std::max(out[y*size+x],z);
            }
        }
    }
}
