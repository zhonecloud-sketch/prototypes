// Bake the distant cumulus layer once so a phone never marches its rays.
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <vector>

using namespace std;
struct RGB {
    double r, g, b;
    RGB operator+(RGB other) const {return {r+other.r,g+other.g,b+other.b};}
    RGB operator*(double f) const {return {r*f,g*f,b*f};}
};
double sat(double x) {return clamp(x,0.,1.);}
double ease(double x) {x=sat(x);return x*x*(3.-2.*x);}
double blend(double a,double b,double t) {return a+t*(b-a);}
double noiseHash(int x,int y,int z) {
    uint32_t n=x*67783u+y*438271u+z*4139u;
    n^=n>>16; n*=0x7feb352d; n^=n>>15; n*=0x846ca68b; n^=n>>16;
    return n/4294967296.;
}
double noise(double x,double y,double z) {
    int i=int(floor(x)),j=int(floor(y)),k=int(floor(z));
    double a=ease(x-i),b=ease(y-j),c=ease(z-k);
    auto row=[&](int Y,int Z){return blend(noiseHash(i,Y,Z),noiseHash(i+1,Y,Z),a);};
    return blend(blend(row(j,k),row(j+1,k),b),
                 blend(row(j,k+1),row(j+1,k+1),b),c);
}
double cloud(double x,double y,double z) {
    double f=1.-abs(y)*1.4;
    for(double w=1.;w>.08;w*=.5) {
        f+=(noise(x/w,y/w,z/w)-.5)*w;
    }
    return sat((f-.79)*3.2);
}
RGB trace(double u,double v,int i,int j) {
    RGB zenith{13,18,54}, horizon{88,92,175}, sunset{240,131,123};
    double k=ease((v-.02)*1.96),l=ease((v-.31)*3.18);
    RGB col=(zenith*(1-k)+horizon*k)*(1-l)+sunset*l;
    double m=ease((v-.64)*3.2);
    col=col*(1-m)+RGB{26,23,55}*m;
    col=col+RGB{55,43,18}*exp(-20*((u-.74)*(u-.74)+(v-.43)*(v-.43)));
    if(v>.34 && v<.94) {
        double trans=1.;
        RGB fog{0,0,0};
        double jitter=noiseHash(i,j,12);
        for(int s=0;s<88 && trans>.008;++s) {
            double z=3.+(s+jitter)*.079;
            double x=(u-.5)*z*2.,y=(.615-v)*z+.37;
            if(abs(y)>1.18) continue;
            double d=cloud(x,y,z);
            if(d<=0.) continue;
            double sun=sat(.55+1.34*(d-cloud(x+.19,y+.22,z+.034)));
            RGB source=RGB{67,48,107} + RGB{163,113,64}*sun;
            double opacity=1-exp(-d*.27);
            fog=fog+source*(opacity*trans);
            trans*=1.-opacity;
        }
        col=col*trans+fog;
    }
    double star=v<.54 && noiseHash(i,j,1)>.99955 ? 156. : 0.;
    return col+RGB{1,1,1}*(star+noiseHash(i,j,5)*3-1.5);
}
int main(int argc,char** argv) {
    if(argc!=2) return 1;
    constexpr int width=1536,height=1152;
    vector<unsigned char> buffer(width*height*3);
    #pragma omp parallel for schedule(dynamic)
    for(int j=0;j<height;++j) for(int i=0;i<width;++i) {
        RGB c=trace(i/double(width),j/double(height),i,j);
        int p=3*(j*width+i);
        for(double a:{c.r,c.g,c.b}) buffer[p++]=static_cast<unsigned char>(clamp(a,0.,255.));
    }
    FILE* file=nullptr;
    if(fopen_s(&file,argv[1],"wb")) return 2;
    fprintf(file,"P6\n%d %d\n255\n",width,height);
    auto bytes=fwrite(buffer.data(),1,buffer.size(),file);
    fclose(file);
    return bytes==buffer.size()?0:3;
}
